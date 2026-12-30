import { countryOfPlace } from '../../../openings/application/place-names.js';
import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { htmlToText } from '../html-to-text.js';
import { requestList, untilStopped } from '../job-pages.js';
import { isRemotePlace } from '../list-html.js';
import { readJson } from '../read-json.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import type { GreenhouseCompany } from './greenhouse-companies.js';
import {
  greenhouseBoardSchema,
  type GreenhouseJob,
} from './greenhouse-jobs.schema.js';

/**
 * Reads the openings of one company from the public API of Greenhouse. One
 * request gives them all, with their texts.
 */
export class GreenhouseSource implements JobSource {
  readonly id: string;
  /** Not an address: the one of its page does not start with the company. */
  readonly name: string;
  readonly url: string;
  readonly country: string;
  private readonly site: SiteClient;

  constructor(
    private readonly company: GreenhouseCompany,
    options: SiteClientOptions = {},
  ) {
    this.id = `greenhouse:${company.account}`;
    this.name = company.name;
    this.url = `https://job-boards.greenhouse.io/${company.account}`;
    this.country = company.country;
    this.site = new SiteClient(options);
  }

  async fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    const jobs = await untilStopped(
      this.id,
      () => this.readJobs(signal),
      signal,
    );
    return jobs.map((job) => this.toOpening(job));
  }

  private readJobs(signal?: AbortSignal): Promise<GreenhouseJob[]> {
    return requestList(
      this.site,
      {
        sourceId: this.id,
        what: 'the list',
        url: `https://boards-api.greenhouse.io/v1/boards/${this.company.account}/jobs?content=true`,
        read: readBoard,
      },
      signal,
    );
  }

  private toOpening(job: GreenhouseJob): CollectedOpening {
    const location = removeEmails(job.location.name.trim());
    return {
      sourceId: this.id,
      externalId: String(job.id),
      title: removeEmails(job.title.trim()),
      company: job.company_name,
      location,
      country: countryOfPlace(location, this.company.country),
      remote: isRemotePlace(location),
      description: removeEmails(htmlToText(job.content)),
      postedAt: job.first_published ?? null,
      closesAt: null,
      url: job.absolute_url,
    };
  }
}

function readBoard(body: string): GreenhouseJob[] {
  const { jobs, meta } = readJson(body, greenhouseBoardSchema);
  if (jobs.length !== meta.total) {
    throw new Error(`has ${jobs.length} of ${meta.total} jobs`);
  }
  return jobs;
}
