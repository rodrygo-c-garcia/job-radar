import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { requestList, untilStopped } from '../job-pages.js';
import { readJson } from '../read-json.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import { READ_DIRECTLY } from './himalayas-companies.js';
import {
  type HimalayasJob,
  type HimalayasPage,
  himalayasPageSchema,
} from './himalayas-jobs.schema.js';
import { reachOf } from './himalayas-reach.js';
import { textOf } from './himalayas-text.js';

/**
 * Remote jobs that accept Bolivia and are in Spanish or ask for it. The default
 * order is by activity, and a job that moves while it is read can be missed.
 */
const SEARCH =
  'https://himalayas.app/jobs/api/search?country=BO&languages=es&ai_training=hide&sort=nameAToZ';
const PAGE_SIZE = 20;
/** Twice the ones that it has. More of them is a list that does not end. */
const MAX_PAGES = 60;
/** The total is an estimate, so only a list much shorter than it was cut. */
const MIN_PART_OF_TOTAL = 0.75;

/**
 * Reads the public search of Himalayas, with the remote jobs of many companies
 * and countries. Its pages have everything, so no job needs a visit.
 */
export class HimalayasSource implements JobSource {
  readonly id = 'himalayas';
  readonly name = 'himalayas.app';
  readonly country = null;
  private readonly now: () => Date;
  private readonly site: SiteClient;

  constructor({ now }: { now: () => Date }, options: SiteClientOptions = {}) {
    this.now = now;
    this.site = new SiteClient(options);
  }

  async fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    const jobs = await untilStopped(
      this.id,
      () => this.readJobs(signal),
      signal,
    );
    const now = this.now();
    return jobs
      .filter(
        ({ companySlug, expiryDate }) =>
          !READ_DIRECTLY.has(companySlug) && expiryDate > now,
      )
      .map((job) => this.toOpening(job));
  }

  /** Only a page without jobs is the end: the others can be short. */
  private async readJobs(signal?: AbortSignal): Promise<HimalayasJob[]> {
    const jobs = new Map<string, HimalayasJob>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (page > 1) await this.site.pause(signal);
      const { jobs: found, totalCount } = await this.readPage(page, signal);
      if (found.length === 0) {
        if (jobs.size < totalCount * MIN_PART_OF_TOTAL) {
          throw new SourceReadError(
            this.id,
            `page ${page} has no jobs, after ${jobs.size} of about ${totalCount}`,
          );
        }
        return [...jobs.values()];
      }
      // One can move to the next page while the list is read.
      for (const job of found) jobs.set(job.guid, job);
    }
    throw new SourceReadError(
      this.id,
      `the list has more than ${MAX_PAGES} pages`,
    );
  }

  private readPage(page: number, signal?: AbortSignal): Promise<HimalayasPage> {
    return requestList(
      this.site,
      {
        sourceId: this.id,
        what: `page ${page}`,
        url: `${SEARCH}&page=${page}`,
        read: (body) => readPageOf(body, page),
      },
      signal,
    );
  }

  private toOpening(job: HimalayasJob): CollectedOpening {
    return {
      sourceId: this.id,
      externalId: job.guid,
      title: removeEmails(job.title.trim()),
      company: job.companyName.trim(),
      location: 'Remote',
      ...reachOf(job),
      // It says which ones the job asks for, and not the one of its text.
      language: 'unknown',
      remote: true,
      description: removeEmails(textOf(job)),
      postedAt: null,
      closesAt: null,
      url: job.applicationLink,
    };
  }
}

function readPageOf(body: string, page: number): HimalayasPage {
  const answer = readJson(body, himalayasPageSchema);
  // Another size of page would skip jobs.
  if (answer.offset !== (page - 1) * PAGE_SIZE) {
    throw new Error(`starts at the job ${answer.offset}`);
  }
  return answer;
}
