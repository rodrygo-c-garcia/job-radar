import { z } from 'zod';
import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { htmlToText } from '../html-to-text.js';
import { requestList, untilStopped } from '../job-pages.js';
import { shortenPlace } from '../list-html.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import type { WorkableCompany } from './workable-companies.js';
import {
  type WorkableAccount,
  workableAccountSchema,
  type WorkableJob,
} from './workable-jobs.schema.js';

/**
 * Reads the openings of one company from the public list that Workable has for
 * the sites of its customers. One request gives them all, with their texts.
 */
export class WorkableSource implements JobSource {
  readonly id: string;
  /** It leads to the page of the company in apply.workable.com. */
  readonly name: string;
  private readonly site: SiteClient;

  constructor(
    private readonly company: WorkableCompany,
    options: SiteClientOptions = {},
  ) {
    this.id = `workable:${company.account}`;
    this.name = `${company.account}.workable.com`;
    this.site = new SiteClient(options);
  }

  async fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    const { name, jobs } = await untilStopped(
      this.id,
      () => this.readAccount(signal),
      signal,
    );
    return jobs.map((job) => this.toOpening(name, job));
  }

  private readAccount(signal?: AbortSignal): Promise<WorkableAccount> {
    return requestList(
      this.site,
      {
        sourceId: this.id,
        what: 'the list',
        url: `https://apply.workable.com/api/v1/widget/accounts/${this.company.account}?details=true`,
        read: readAccount,
      },
      signal,
    );
  }

  private toOpening(company: string, job: WorkableJob): CollectedOpening {
    const places = job.locations.filter(({ hidden }) => !hidden);
    const codes = places.flatMap(({ countryCode }) => countryCode ?? []);
    const { country } = this.company;
    return {
      sourceId: this.id,
      externalId: job.shortcode,
      title: removeEmails(htmlToText(job.title)),
      company,
      location: removeEmails(places.map(placeText).filter(Boolean).join(' / ')),
      // A job in several countries is also in the one of the company.
      country: codes.includes(country) ? country : (codes[0] ?? country),
      remote: job.telecommuting,
      description: removeEmails(htmlToText(job.description)),
      postedAt: job.published_on,
      closesAt: null,
      url: job.url,
    };
  }
}

function placeText({
  city,
  country,
}: WorkableJob['locations'][number]): string {
  return [city, shortenPlace(country ?? '')].filter(Boolean).join(', ');
}

/** The errors do not quote the answer. */
function readAccount(body: string): WorkableAccount {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error('is not valid JSON');
  }
  const account = workableAccountSchema.safeParse(data);
  if (account.success) return account.data;
  throw new Error(
    `has an unexpected shape:\n${z.prettifyError(account.error)}`,
  );
}
