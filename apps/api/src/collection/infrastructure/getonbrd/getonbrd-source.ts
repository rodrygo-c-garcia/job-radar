import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { requestList, untilStopped } from '../job-pages.js';
import { readJson } from '../read-json.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import {
  type GetOnBrdJob,
  type GetOnBrdPage,
  getOnBrdPageSchema,
} from './getonbrd-jobs.schema.js';
import { reachOf } from './getonbrd-reach.js';
import { textOf } from './getonbrd-text.js';

type Category = NonNullable<CollectedOpening['category']>;

/** The ones that it reads, in this order, and what each one is about. */
const CATEGORIES: readonly [name: string, category: Category][] = [
  ['programming', 'development'],
  ['mobile-developer', 'development'],
  ['data-science-analytics', 'data'],
  ['sysadmin-devops-qa', 'development'],
  ['machine-learning-ai', 'data'],
];
const PAGE_SIZE = 100;
/** Without it a relation is only a number, and its name is in no other place. */
const EXPANDED = encodeURIComponent(
  JSON.stringify([
    'company',
    'location_regions',
    'location_tenants',
    'location_cities',
    'seniority',
    'modality',
    'tags',
  ]),
);

/**
 * Reads the categories of software of the public API of Get on Board, with the
 * jobs of many companies and countries. Its pages have everything, so no job
 * needs a visit.
 */
export class GetOnBrdSource implements JobSource {
  readonly id = 'getonbrd';
  readonly name = 'getonbrd.com';
  readonly country = null;
  private readonly site: SiteClient;

  constructor(options: SiteClientOptions = {}) {
    this.site = new SiteClient(options);
  }

  async fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    return untilStopped(this.id, () => this.readCategories(signal), signal);
  }

  private async readCategories(
    signal?: AbortSignal,
  ): Promise<CollectedOpening[]> {
    const openings = new Map<string, CollectedOpening>();
    for (const [index, [name, category]] of CATEGORIES.entries()) {
      if (index > 0) await this.site.pause(signal);
      for (const job of await this.readCategory(name, signal)) {
        // A job can be in two categories: the first one counts.
        if (!openings.has(job.id)) {
          openings.set(job.id, this.toOpening(job, category));
        }
      }
    }
    return [...openings.values()];
  }

  private async readCategory(
    category: string,
    signal?: AbortSignal,
  ): Promise<GetOnBrdJob[]> {
    const first = await this.readPage(category, 1, signal);
    const jobs = [...first.data];
    const pages = first.meta.total_pages;
    for (let page = 2; page <= pages; page++) {
      await this.site.pause(signal);
      const { data, meta } = await this.readPage(category, page, signal);
      const known = new Set(jobs.map(({ id }) => id));
      // The list moved between two pages, so another job may be missing.
      if (data.some(({ id }) => known.has(id))) {
        throw this.pageError(category, page, 'has repeated jobs');
      }
      if (meta.total_pages !== pages) {
        throw this.pageError(
          category,
          page,
          `says that there are ${meta.total_pages} pages, and the first one ${pages}`,
        );
      }
      jobs.push(...data);
    }
    return jobs;
  }

  private readPage(
    category: string,
    page: number,
    signal?: AbortSignal,
  ): Promise<GetOnBrdPage> {
    return requestList(
      this.site,
      {
        sourceId: this.id,
        what: nameOf(category, page),
        url: `https://www.getonbrd.com/api/v0/categories/${category}/jobs?per_page=${PAGE_SIZE}&page=${page}&expand=${EXPANDED}`,
        read: (body) => readPageOf(body, page),
      },
      signal,
    );
  }

  private pageError(category: string, page: number, reason: string): Error {
    return new SourceReadError(this.id, `${nameOf(category, page)} ${reason}`);
  }

  private toOpening(
    { id, attributes, links }: GetOnBrdJob,
    category: Category,
  ): CollectedOpening {
    return {
      sourceId: this.id,
      externalId: id,
      title: removeEmails(attributes.title.trim()),
      company: attributes.company.data.attributes.name.trim(),
      ...reachOf(attributes),
      language: languageOf(attributes.lang),
      category,
      description: removeEmails(textOf(attributes)),
      postedAt: attributes.published_at,
      closesAt: null,
      url: links.public_url,
    };
  }
}

function nameOf(category: string, page: number): string {
  return `page ${page} of ${category}`;
}

/** The site gives no total of jobs, but only its last page can be short. */
function readPageOf(body: string, page: number): GetOnBrdPage {
  const answer = readJson(body, getOnBrdPageSchema);
  const { data, meta } = answer;
  if (meta.page !== page) throw new Error(`answered with page ${meta.page}`);
  const isLast = page >= meta.total_pages;
  const isShort = isLast
    ? data.length === 0 && page > 1
    : data.length < PAGE_SIZE;
  if (isShort) {
    throw new Error(
      `has ${data.length} jobs, and there are ${meta.total_pages} pages`,
    );
  }
  if (new Set(data.map(({ id }) => id)).size < data.length) {
    throw new Error('has repeated jobs');
  }
  return answer;
}

/** The site says it for the application, so it is less than the text. */
function languageOf(lang: string): CollectedOpening['language'] {
  if (lang === 'es') return 'es';
  return /^[a-z]{2}$/.test(lang) ? 'other' : 'unknown';
}
