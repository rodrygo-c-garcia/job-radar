import { applyFirstFilter } from '../../../openings/application/first-filter.js';
import type { FindStoredOpeningsUseCase } from '../../../openings/application/use-cases/find-stored-openings.use-case.js';
import type { DiscardedTitleRepository } from '../../application/ports/discarded-title-repository.port.js';
import {
  type CollectedOpening,
  type JobSource,
  ReadStoppedError,
  SourceReadError,
} from '../../application/ports/job-source.port.js';
import { htmlToText } from '../html-to-text.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import { type JobPosting, readJobPosting } from './trabajito-page.js';
import {
  type ListedJob,
  readSitemap,
  TRABAJITO_SITE,
} from './trabajito-sitemap.js';

const COUNTRY = 'BO';
/** The site uses it as a city. */
const REMOTE_CITY = 'remoto';
const GONE_STATUSES = [404, 410];
/** The whole site asks to wait or is down. Another error is of that page. */
const SITE_STATUSES = [429, 502, 503, 504];
/** Fewer unreadable pages can be mistakes of those postings, not of the site. */
const MIN_UNREADABLE = 3;
/** Known pages to try when many of the new ones are unreadable. */
const MAX_KNOWN_TRIES = 3;

export interface TrabajitoDependencies {
  storedOpenings: Pick<FindStoredOpeningsUseCase, 'execute'>;
  discardedTitles: DiscardedTitleRepository;
  logger: { warn(message: string): void };
  now: () => Date;
}

/** `gone`: it no longer exists. `unreadable`: it has no valid posting. */
type PageResult = CollectedOpening | 'gone' | 'unreadable';

interface ReadPage {
  lastModified: Date;
  result: PageResult;
}

/**
 * Reads trabajito.com.bo. Its sitemap lists every job, but only with an address
 * and the date of its last change, so each job needs a visit to its page. It
 * visits only the ones that may matter and are new or changed.
 */
export class TrabajitoSource implements JobSource {
  readonly id = 'trabajito';
  readonly name = 'trabajito.com.bo';
  private readonly site: SiteClient;
  /**
   * Pages already downloaded, by external id. After a failure in the middle,
   * the next attempt goes on from here.
   */
  private readonly pages = new Map<string, ReadPage>();

  constructor(
    private readonly dependencies: TrabajitoDependencies,
    options: SiteClientOptions = {},
  ) {
    this.site = new SiteClient(options);
  }

  async fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    try {
      return await this.read(signal);
    } catch (error) {
      if (signal?.aborted) throw new ReadStoppedError(this.id);
      throw error;
    }
  }

  private async read(signal?: AbortSignal): Promise<CollectedOpening[]> {
    const { storedOpenings } = this.dependencies;
    const stored = new Map(
      (await storedOpenings.execute(this.id)).map((opening) => [
        opening.externalId,
        opening,
      ]),
    );
    const jobs = await this.readSitemap(signal);

    const known: CollectedOpening[] = [];
    const toVisit: ListedJob[] = [];
    const discarded: string[] = [];
    for (const job of jobs) {
      const opening = stored.get(job.externalId);
      if (opening && isSameTime(opening.sourceUpdatedAt, job.lastModified)) {
        known.push(opening);
        continue;
      }
      const filtered = applyFirstFilter({
        title: job.title,
        location: job.city,
        country: COUNTRY,
        remote: job.city === REMOTE_CITY,
      });
      if (filtered === 'pass') toVisit.push(job);
      else if (opening) known.push(opening);
      else if (filtered === 'other-topic') discarded.push(job.url);
    }
    await this.recordDiscarded(discarded);

    const read = await this.readPages(toVisit, known, signal);
    // A page that cannot be understood does not mean that its job closed, nor
    // that a closed one is open again.
    const kept = toVisit
      .filter((job) => this.pages.get(job.externalId)?.result === 'unreadable')
      .flatMap((job) => stored.get(job.externalId) ?? [])
      .filter(({ closedAt }) => closedAt === null);
    this.finishRead();
    return [...known, ...kept, ...read];
  }

  /** Only to measure the filter, so a problem here does not stop the read. */
  private async recordDiscarded(urls: string[]): Promise<void> {
    const { discardedTitles, logger, now } = this.dependencies;
    try {
      await discardedTitles.save(this.id, urls.map(removeEmails), now());
    } catch (error) {
      logger.warn(
        `${this.id}: the discarded titles were not recorded: ${messageOf(error)}`,
      );
    }
  }

  private async readSitemap(signal?: AbortSignal): Promise<ListedJob[]> {
    const { response, body } = await this.request(
      'the sitemap',
      `${TRABAJITO_SITE}/sitemap.xml`,
      signal,
    );
    if (response.status !== 200) {
      throw this.error(`the sitemap answered HTTP ${response.status}`);
    }
    try {
      return readSitemap(body);
    } catch (error) {
      throw this.error(`the sitemap ${messageOf(error)}`, { cause: error });
    }
  }

  /** The openings of these jobs, from the pages in memory or the site. */
  private async readPages(
    jobs: ListedJob[],
    known: CollectedOpening[],
    signal?: AbortSignal,
  ): Promise<CollectedOpening[]> {
    this.forgetOldPages(jobs);
    for (const job of jobs) {
      if (this.pages.has(job.externalId)) continue;
      await this.site.pause(signal);
      const result = await this.readPage(job, signal);
      this.pages.set(job.externalId, {
        lastModified: job.lastModified,
        result,
      });
    }

    const results = [...this.pages.values()].map(({ result }) => result);
    const openings = results.filter((result) => typeof result === 'object');
    const unreadable = results.filter((result) => result === 'unreadable');
    if (
      unreadable.length >= MIN_UNREADABLE &&
      unreadable.length > openings.length &&
      !(await this.canReadKnown(known, signal))
    ) {
      this.finishRead();
      throw this.error(
        `${unreadable.length} of ${unreadable.length + openings.length} job pages have no readable JobPosting: the site may have changed`,
      );
    }
    return openings;
  }

  /**
   * Whether a page that was read before is still readable. The broken postings
   * are visited on every read and the good ones are not, so counting them does
   * not tell a site that changed from a few mistakes.
   */
  private async canReadKnown(
    known: CollectedOpening[],
    signal?: AbortSignal,
  ): Promise<boolean> {
    for (const { url } of known.slice(0, MAX_KNOWN_TRIES)) {
      await this.site.pause(signal);
      const { response, body } = await this.request(url, url, signal);
      if (GONE_STATUSES.includes(response.status)) continue;
      return response.status === 200 && readJobPosting(body) !== null;
    }
    return false;
  }

  /** Leaves in memory only what is still pending and did not change. */
  private forgetOldPages(jobs: ListedJob[]): void {
    const pending = new Map(jobs.map((job) => [job.externalId, job]));
    for (const [externalId, { lastModified }] of this.pages) {
      if (!isSameTime(pending.get(externalId)?.lastModified, lastModified)) {
        this.pages.delete(externalId);
      }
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

  private async readPage(
    job: ListedJob,
    signal?: AbortSignal,
  ): Promise<PageResult> {
    const { response, body } = await this.request(job.url, job.url, signal);
    if (GONE_STATUSES.includes(response.status)) return 'gone';

    if (SITE_STATUSES.includes(response.status)) {
      throw this.error(`${job.url} answered HTTP ${response.status}`);
    }
    // A redirect is not followed: it could end in any page, even of another
    // site.
    const isOk = response.status === 200;
    const posting = isOk ? readJobPosting(body) : null;
    if (posting) return this.toOpening(job, posting);
    const reason = isOk
      ? 'it has no readable JobPosting'
      : `it answered HTTP ${response.status}`;
    this.dependencies.logger.warn(`${this.id}: left out ${job.url}, ${reason}`);
    return 'unreadable';
  }

  private async request(what: string, url: string, signal?: AbortSignal) {
    try {
      return await this.site.get(url, { signal, redirect: 'manual' });
    } catch (cause) {
      throw this.error(`${what} could not be read: ${messageOf(cause)}`, {
        cause,
      });
    }
  }

  private error(reason: string, options?: ErrorOptions): SourceReadError {
    return new SourceReadError(this.id, reason, options);
  }

  private toOpening(job: ListedJob, posting: JobPosting): CollectedOpening {
    const address = posting.jobLocation?.address;
    return {
      sourceId: this.id,
      externalId: job.externalId,
      title: removeEmails(htmlToText(posting.title)),
      company: removeEmails(htmlToText(posting.hiringOrganization?.name ?? '')),
      location: removeEmails(address?.addressLocality ?? job.city),
      country: address?.addressCountry ?? COUNTRY,
      remote:
        posting.jobLocationType === 'TELECOMMUTE' || job.city === REMOTE_CITY,
      description: removeEmails(htmlToText(posting.description)),
      postedAt: posting.datePosted,
      closesAt: posting.validThrough ?? null,
      url: job.url,
      sourceUpdatedAt: job.lastModified,
    };
  }
}

function isSameTime(a: Date | undefined, b: Date): boolean {
  return a?.getTime() === b.getTime();
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
