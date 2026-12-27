import { applyFirstFilter } from '../../openings/application/first-filter.js';
import type { CollectedOpening } from '../application/ports/job-source.port.js';
import {
  JobPages,
  type PagedSourceDependencies,
  requestList,
} from './job-pages.js';
import { SiteClient, type SiteClientOptions } from './site-client.js';

/** What the list of a company shows of a job. */
export interface BoardJob {
  externalId: string;
  url: string;
  title: string;
  location: string;
  /** ISO 3166-1 alpha-2 code. */
  country: string;
  remote: boolean;
  /** Plain text. Only when the list has it all, so there is no page to visit. */
  description?: string;
}

/** What only the page of a job has. */
export interface BoardPage {
  /** Plain text. */
  description: string;
  /** Null when the site does not say it: then it is the day it was first seen. */
  postedAt: Date | null;
}

interface SeenJob extends BoardJob {
  firstSeenAt: Date;
  /** When its page has to be visited in every read. */
  visitedAt: Date | null;
}

export interface JobBoardOptions {
  sourceId: string;
  company: string;
  listUrl: string;
  /** Throws when something of the list is not as expected. */
  readList: (html: string) => BoardJob[];
  /** Not for a site whose list has all the texts. */
  readPage?: (html: string) => BoardPage | 'gone' | null;
  /**
   * The list keeps jobs that closed and only their pages say it, so the ones
   * of software are visited in every read.
   */
  isListOld?: boolean;
}

/**
 * The jobs of a company that has a list without texts nor dates, and a page for
 * each job. Only the pages that may matter are visited, once: the list does not
 * say when a job changed, so another title or place is the only sign of it. A list
 * can also have the texts of some jobs, or of all.
 */
export class JobBoard {
  private readonly site: SiteClient;
  private readonly pages: JobPages<SeenJob, BoardPage>;

  constructor(
    private readonly options: JobBoardOptions,
    private readonly dependencies: PagedSourceDependencies,
    client: SiteClientOptions = {},
  ) {
    this.site = new SiteClient(client);
    this.pages = new JobPages({
      sourceId: options.sourceId,
      site: this.site,
      logger: dependencies.logger,
      expected: 'JobPosting',
      readPage: options.readPage ?? (() => null),
      toOpening: (job, page) => this.toOpening(job, page),
      versionOf: ({ title, location, remote, visitedAt }) =>
        JSON.stringify([title, location, remote, visitedAt]),
    });
  }

  /** Every job of the list, also the ones that are not of software. */
  async read(signal?: AbortSignal): Promise<CollectedOpening[]> {
    const { sourceId, listUrl, readList, isListOld = false } = this.options;
    const { storedOpenings, now } = this.dependencies;
    const stored = new Map(
      (await storedOpenings.execute(sourceId)).map((opening) => [
        opening.externalId,
        opening,
      ]),
    );
    const jobs = await requestList(
      this.site,
      { sourceId, what: 'the list', url: listUrl, read: readList },
      signal,
    );

    const known: CollectedOpening[] = [];
    const readBefore: CollectedOpening[] = [];
    const toVisit: SeenJob[] = [];
    for (const listed of jobs) {
      const opening = stored.get(listed.externalId);
      const job = {
        ...listed,
        firstSeenAt: opening?.postedAt ?? now(),
        visitedAt: isListOld ? now() : null,
      };
      const wasVisited =
        !isListOld &&
        job.description === undefined &&
        opening !== undefined &&
        opening.description !== '' &&
        opening.title === job.title &&
        opening.location === job.location &&
        opening.remote === job.remote;
      const needsVisit = !wasVisited && job.description === undefined;
      if (needsVisit && applyFirstFilter(job) === 'pass') {
        toVisit.push(job);
        continue;
      }
      const kept = this.toOpening(job, {
        description: wasVisited ? opening.description : (job.description ?? ''),
        postedAt: null,
      });
      known.push(kept);
      if (wasVisited) readBefore.push(kept);
    }
    return this.pages.read(
      { toVisit, known, readBefore, stored, isListOld },
      signal,
    );
  }

  private toOpening(job: SeenJob, page: BoardPage): CollectedOpening {
    return {
      sourceId: this.options.sourceId,
      externalId: job.externalId,
      title: job.title,
      company: this.options.company,
      location: job.location,
      country: job.country,
      remote: job.remote,
      description: page.description,
      postedAt: page.postedAt ?? job.firstSeenAt,
      closesAt: null,
      url: job.url,
    };
  }
}
