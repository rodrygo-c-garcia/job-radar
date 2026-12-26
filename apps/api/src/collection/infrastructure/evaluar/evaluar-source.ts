import { z } from 'zod';
import {
  type CollectedOpening,
  type JobSource,
  SourceReadError,
} from '../../application/ports/job-source.port.js';
import { htmlToText } from '../html-to-text.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import { EVALUAR_COUNTRY, type EvaluarCompany } from './evaluar-companies.js';
import { type JobListing, jobListingsSchema } from './job-listings.schema.js';

const PAGE_SIZE = 100;

interface ListingsPage {
  listings: JobListing[];
  total: number;
  pages: number;
}

/** Reads the openings of one company from its evaluar.com WordPress API. */
export class EvaluarSource implements JobSource {
  readonly id: string;
  readonly name: string;
  private readonly site: SiteClient;

  constructor(
    private readonly company: EvaluarCompany,
    options: SiteClientOptions = {},
  ) {
    this.id = `evaluar:${company}`;
    this.name = `${company}.evaluar.com`;
    this.site = new SiteClient(options);
  }

  async fetchOpenings(): Promise<CollectedOpening[]> {
    const first = await this.readPage(1);
    const listings = [...first.listings];
    for (let page = 2; page <= first.pages; page++) {
      await this.site.pause();
      listings.push(...(await this.readPage(page)).listings);
    }

    // If the list changes while it is read, an item can repeat and hide
    // another one, so count each id once.
    const unique = new Map(listings.map((listing) => [listing.id, listing]));
    if (unique.size < first.total) {
      throw new SourceReadError(
        this.id,
        `incomplete read, got ${unique.size} of ${first.total} openings`,
      );
    }
    return [...unique.values()]
      .filter((listing) => !listing.meta._filled)
      .map((listing) => this.toOpening(listing));
  }

  private async readPage(page: number): Promise<ListingsPage> {
    const { response, body } = await this.request(page);
    if (response.status !== 200) {
      throw this.pageError(page, `answered HTTP ${response.status}`);
    }

    const listings = jobListingsSchema.safeParse(this.parseJson(page, body));
    if (!listings.success) {
      throw this.pageError(
        page,
        `has an unexpected shape:\n${z.prettifyError(listings.error)}`,
      );
    }
    return {
      listings: listings.data,
      total: this.readCount(page, response, 'X-WP-Total'),
      pages: this.readCount(page, response, 'X-WP-TotalPages'),
    };
  }

  private async request(page: number) {
    const url = `https://${this.company}.evaluar.com/wp-json/wp/v2/job-listings?per_page=${PAGE_SIZE}&page=${page}`;
    try {
      return await this.site.get(url);
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw this.pageError(page, `could not be read: ${reason}`, { cause });
    }
  }

  private parseJson(page: number, body: string): unknown {
    try {
      return JSON.parse(body);
    } catch {
      // The original error quotes the body, which may hold a recruiter contact.
      throw this.pageError(page, 'is not valid JSON');
    }
  }

  private readCount(page: number, response: Response, name: string): number {
    const value = response.headers.get(name);
    if (!value || !/^\d+$/.test(value)) {
      throw this.pageError(page, `has no valid ${name} header`);
    }
    return Number(value);
  }

  private pageError(page: number, reason: string, options?: ErrorOptions) {
    return new SourceReadError(this.id, `page ${page} ${reason}`, options);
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
