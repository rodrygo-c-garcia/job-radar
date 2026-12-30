import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { htmlToText } from '../html-to-text.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import { WordPressList } from '../wordpress-list.js';
import { EVALUAR_COUNTRY, type EvaluarCompany } from './evaluar-companies.js';
import { type JobListing, jobListingsSchema } from './job-listings.schema.js';

/** Reads the openings of one company from its evaluar.com WordPress API. */
export class EvaluarSource implements JobSource {
  readonly id: string;
  readonly name: string;
  readonly country = EVALUAR_COUNTRY;
  private readonly list: WordPressList<JobListing>;

  constructor(company: EvaluarCompany, options: SiteClientOptions = {}) {
    this.id = `evaluar:${company}`;
    this.name = `${company}.evaluar.com`;
    this.list = new WordPressList({
      sourceId: this.id,
      site: new SiteClient(options),
      url: `https://${this.name}/wp-json/wp/v2/job-listings`,
      schema: jobListingsSchema,
    });
  }

  async fetchOpenings(): Promise<CollectedOpening[]> {
    return (await this.list.read())
      .filter((listing) => !listing.meta._filled)
      .map((listing) => this.toOpening(listing));
  }

  private toOpening(listing: JobListing): CollectedOpening {
    return {
      sourceId: this.id,
      externalId: String(listing.id),
      title: removeEmails(htmlToText(listing.title.rendered)),
      company: listing.meta._company_name,
      location: listing.meta._job_location,
      country: EVALUAR_COUNTRY,
      remote: listing.meta._remote_position,
      description: removeEmails(htmlToText(listing.content.rendered)),
      postedAt: listing.date_gmt,
      closesAt: null,
      url: listing.link,
    };
  }
}
