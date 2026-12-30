import { applyFirstFilter } from '../../../openings/application/first-filter.js';
import type { DiscardedTitleRepository } from '../../application/ports/discarded-title-repository.port.js';
import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { htmlToText } from '../html-to-text.js';
import {
  JobPages,
  messageOf,
  requestList,
  untilStopped,
  type PagedSourceDependencies,
} from '../job-pages.js';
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

export interface TrabajitoDependencies extends PagedSourceDependencies {
  discardedTitles: DiscardedTitleRepository;
}

/**
 * Reads trabajito.com.bo. Its sitemap lists every job, but only with an address
 * and the date of its last change, so each job needs a visit to its page. It
 * visits only the ones that may matter and are new or changed.
 */
export class TrabajitoSource implements JobSource {
  readonly id = 'trabajito';
  readonly name = 'trabajito.com.bo';
  readonly country = COUNTRY;
  private readonly site: SiteClient;
  private readonly pages: JobPages<ListedJob, JobPosting>;

  constructor(
    private readonly dependencies: TrabajitoDependencies,
    options: SiteClientOptions = {},
  ) {
    this.site = new SiteClient(options);
    this.pages = new JobPages({
      sourceId: this.id,
      site: this.site,
      logger: dependencies.logger,
      expected: 'JobPosting',
      readPage: readJobPosting,
      toOpening: (job, posting) => this.toOpening(job, posting),
      versionOf: ({ lastModified }) => lastModified.toISOString(),
    });
  }

  fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    return untilStopped(this.id, () => this.read(signal), signal);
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

    return this.pages.read({ toVisit, known, stored }, signal);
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

  private readSitemap(signal?: AbortSignal): Promise<ListedJob[]> {
    return requestList(
      this.site,
      {
        sourceId: this.id,
        what: 'the sitemap',
        url: `${TRABAJITO_SITE}/sitemap.xml`,
        read: readSitemap,
      },
      signal,
    );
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
