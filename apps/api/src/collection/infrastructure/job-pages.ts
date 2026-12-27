import type { FindStoredOpeningsUseCase } from '../../openings/application/use-cases/find-stored-openings.use-case.js';
import {
  type CollectedOpening,
  ReadStoppedError,
  SourceReadError,
} from '../application/ports/job-source.port.js';
import type { SiteClient, SiteResponse } from './site-client.js';

const GONE_STATUSES = [404, 410];
/** The whole site asks to wait or is down. Another error is of that page. */
const SITE_STATUSES = [429, 502, 503, 504];
/** Fewer unreadable pages can be mistakes of those postings, not of the site. */
const MIN_UNREADABLE = 3;
/** Known pages to try when many of the new ones are unreadable. */
const MAX_KNOWN_TRIES = 3;

/** A job with a page of its own. */
export interface JobWithPage {
  externalId: string;
  url: string;
}

export interface SourceLogger {
  warn(message: string): void;
}

/** What a source needs to visit only the pages that it has not read. */
export interface PagedSourceDependencies {
  storedOpenings: Pick<FindStoredOpeningsUseCase, 'execute'>;
  logger: SourceLogger;
  now: () => Date;
}

export interface JobPagesOptions<Job extends JobWithPage, Page> {
  sourceId: string;
  site: SiteClient;
  logger: SourceLogger;
  /** What `readPage` looks for, for the messages. */
  expected: string;
  /** `gone` when the page says that its job closed. Null without `expected`. */
  readPage: (html: string) => Page | 'gone' | null;
  toOpening: (job: Job, page: Page) => CollectedOpening;
  /** Another value when the page may have changed. */
  versionOf: (job: Job) => string;
}

export interface PagesToRead<Job extends JobWithPage> {
  toVisit: readonly Job[];
  /** The openings that need no visit. */
  known: readonly CollectedOpening[];
  /**
   * Only from a site with few jobs: the ones of `known` whose page was read.
   * There the list is never old, so a page that does not exist is unreadable
   * too. When no page can be read, only one of these tells that the site did
   * not change.
   */
  readBefore?: readonly CollectedOpening[];
  /** The list keeps jobs that closed, although the site has few. */
  isListOld?: boolean;
  /** Everything stored of the source, by external id. */
  stored: ReadonlyMap<string, CollectedOpening & { closedAt: Date | null }>;
}

/**
 * `gone`: it no longer exists or says that it closed, and the list can be old. `unreadable`: it is not
 * as expected.
 */
type PageResult = CollectedOpening | 'gone' | 'unreadable';

interface ReadPage {
  version: string;
  result: PageResult;
}

/**
 * Visits the pages of the jobs of a site one by one, with a pause before each
 * one because the list was read first.
 */
export class JobPages<Job extends JobWithPage, Page> {
  /**
   * Pages already downloaded, by external id. After a failure in the middle,
   * the next attempt goes on from here.
   */
  private readonly pages = new Map<string, ReadPage>();

  constructor(private readonly options: JobPagesOptions<Job, Page>) {}

  /** The openings of a source, from the pages in memory or the site. */
  async read(
    pages: PagesToRead<Job>,
    signal?: AbortSignal,
  ): Promise<CollectedOpening[]> {
    const { toVisit, known, stored } = pages;
    const read = await this.readPages(pages, signal);
    // A page that cannot be understood does not mean that its job closed, nor
    // that a closed one is open again.
    const kept = toVisit
      .filter((job) => this.pages.get(job.externalId)?.result === 'unreadable')
      .flatMap((job) => stored.get(job.externalId) ?? [])
      .filter(({ closedAt }) => closedAt === null);
    this.finishRead();
    return [...known, ...kept, ...read];
  }

  private async readPages(
    { toVisit: jobs, known, readBefore, isListOld }: PagesToRead<Job>,
    signal?: AbortSignal,
  ): Promise<CollectedOpening[]> {
    const { site, sourceId, expected, versionOf } = this.options;
    this.forgetOldPages(jobs);
    for (const job of jobs) {
      if (this.pages.has(job.externalId)) continue;
      await site.pause(signal);
      const result = await this.visit(job, {
        canBeGone: isListOld || readBefore === undefined,
        signal,
      });
      this.pages.set(job.externalId, { version: versionOf(job), result });
    }

    const results = [...this.pages.values()].map(({ result }) => result);
    const openings = results.filter((result) => typeof result === 'object');
    const unreadable = results.filter((result) => result === 'unreadable');
    const isDoubtful = readBefore
      ? unreadable.length > 0 && openings.length === 0
      : unreadable.length >= MIN_UNREADABLE &&
        unreadable.length > openings.length;
    if (
      isDoubtful &&
      !(await this.canReadKnown(
        readBefore ?? known,
        { triesAll: readBefore !== undefined },
        signal,
      ))
    ) {
      this.finishRead();
      throw new SourceReadError(
        sourceId,
        `${unreadable.length} of ${unreadable.length + openings.length} job pages have no readable ${expected}: the site may have changed`,
      );
    }
    return openings;
  }

  /**
   * Whether some page that was read before is still readable. The broken postings
   * are visited on every read and the good ones are not, so counting them does
   * not tell a site that changed from a few mistakes.
   */
  private async canReadKnown(
    known: readonly CollectedOpening[],
    { triesAll }: { triesAll: boolean },
    signal?: AbortSignal,
  ): Promise<boolean> {
    for (const { url } of known.slice(0, MAX_KNOWN_TRIES)) {
      await this.options.site.pause(signal);
      const { response, body } = await this.request(url, signal);
      if (response.status === 200 && this.options.readPage(body) !== null) {
        return true;
      }
      // In a site with few jobs that one can be broken too.
      if (!triesAll && !GONE_STATUSES.includes(response.status)) return false;
    }
    return false;
  }

  /** Leaves in memory only what is still pending and did not change. */
  private forgetOldPages(jobs: readonly Job[]): void {
    const { versionOf } = this.options;
    const pending = new Map(jobs.map((job) => [job.externalId, job]));
    for (const [externalId, { version }] of this.pages) {
      const job = pending.get(externalId);
      if (!job || versionOf(job) !== version) this.pages.delete(externalId);
    }
  }

  /**
   * The next read visits again the pages without an opening. The others stay
   * until they are stored, in case the registration fails.
   */
  private finishRead(): void {
    for (const [externalId, { result }] of this.pages) {
      if (typeof result === 'string') this.pages.delete(externalId);
    }
  }

  private async visit(
    job: Job,
    { canBeGone, signal }: { canBeGone: boolean; signal?: AbortSignal },
  ): Promise<PageResult> {
    const { sourceId, logger, expected, readPage, toOpening } = this.options;
    const { response, body } = await this.request(job.url, signal);
    if (canBeGone && GONE_STATUSES.includes(response.status)) return 'gone';

    if (SITE_STATUSES.includes(response.status)) {
      throw new SourceReadError(
        sourceId,
        `${job.url} answered HTTP ${response.status}`,
      );
    }
    // A redirect is not followed: it could end in any page, even of another
    // site.
    const isOk = response.status === 200;
    const page = isOk ? readPage(body) : null;
    if (page === 'gone') return 'gone';
    if (page !== null) return toOpening(job, page);
    const reason = isOk
      ? `it has no readable ${expected}`
      : `it answered HTTP ${response.status}`;
    logger.warn(`${sourceId}: left out ${job.url}, ${reason}`);
    return 'unreadable';
  }

  private request(url: string, signal?: AbortSignal): Promise<SiteResponse> {
    const { site, sourceId } = this.options;
    return requestPage(site, { sourceId, what: url, url }, signal);
  }
}

export interface PageRequest {
  sourceId: string;
  /** Its name in the error. */
  what: string;
  url: string;
}

/** One request without redirects. An error without an answer names the source. */
export async function requestPage(
  site: SiteClient,
  { sourceId, what, url }: PageRequest,
  signal?: AbortSignal,
): Promise<SiteResponse> {
  try {
    return await site.get(url, { signal, redirect: 'manual' });
  } catch (cause) {
    throw new SourceReadError(
      sourceId,
      `${what} could not be read: ${messageOf(cause)}`,
      { cause },
    );
  }
}

/**
 * A list that has to be readable. `read` throws when it is not as expected,
 * because a job that is missing would be taken as closed.
 */
export async function requestList<T>(
  site: SiteClient,
  request: PageRequest & { read: (body: string) => T },
  signal?: AbortSignal,
): Promise<T> {
  const { sourceId, what, read } = request;
  const { response, body } = await requestPage(site, request, signal);
  if (response.status !== 200) {
    throw new SourceReadError(
      sourceId,
      `${what} answered HTTP ${response.status}`,
    );
  }
  try {
    return read(body);
  } catch (error) {
    throw new SourceReadError(sourceId, `${what} ${messageOf(error)}`, {
      cause: error,
    });
  }
}

/** A read that the stop of the app ends early is not a failure of the source. */
export async function untilStopped<T>(
  sourceId: string,
  read: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (signal?.aborted) throw new ReadStoppedError(sourceId);
    throw error;
  }
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
