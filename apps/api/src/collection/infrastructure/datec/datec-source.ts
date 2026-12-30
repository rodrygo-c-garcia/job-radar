import { load } from 'cheerio';
import { applyFirstFilter } from '../../../openings/application/first-filter.js';
import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { htmlToText } from '../html-to-text.js';
import {
  JobPages,
  untilStopped,
  type PagedSourceDependencies,
} from '../job-pages.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import { WordPressList } from '../wordpress-list.js';
import { type Career, careersSchema } from './careers.schema.js';

const SITE = 'https://www.datec.com.bo';
const COUNTRY = 'BO';
/** "Base: Santa Cruz, La Paz". */
const PLACE = /^Base:\s*(\S.*)$/;

/**
 * Reads the jobs of datec.com.bo. The API of its WordPress has everything but
 * the place, which is only in the page of each job. So it visits the ones that
 * may be of software and are new or changed.
 */
export class DatecSource implements JobSource {
  readonly id = 'datec';
  readonly name = 'datec.com.bo';
  readonly url = `${SITE}/carreras-inicio/`;
  readonly country = COUNTRY;
  private readonly list: WordPressList<Career>;
  private readonly pages: JobPages<CollectedOpening, string>;

  constructor(
    private readonly dependencies: PagedSourceDependencies,
    options: SiteClientOptions = {},
  ) {
    const site = new SiteClient(options);
    this.list = new WordPressList({
      sourceId: this.id,
      site,
      url: `${SITE}/wp-json/wp/v2/carreras`,
      schema: careersSchema,
    });
    this.pages = new JobPages({
      sourceId: this.id,
      site,
      logger: dependencies.logger,
      expected: 'place',
      readPage: readPlace,
      toOpening: (listed, location) => ({ ...listed, location }),
      versionOf: ({ sourceUpdatedAt }) => String(sourceUpdatedAt?.getTime()),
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
    const known: CollectedOpening[] = [];
    const readBefore: CollectedOpening[] = [];
    const toVisit: CollectedOpening[] = [];
    for (const career of await this.list.read(signal)) {
      const listed = this.toOpening(career);
      const before = stored.get(listed.externalId);
      const isSame =
        before?.sourceUpdatedAt?.getTime() === career.modified_gmt.getTime();
      if (before && isSame && before.location !== '') {
        const kept = { ...listed, location: before.location };
        known.push(kept);
        readBefore.push(kept);
      } else if (applyFirstFilter({ ...listed, location: null }) === 'pass') {
        toVisit.push(listed);
      } else {
        known.push(listed);
      }
    }
    return this.pages.read({ toVisit, known, readBefore, stored }, signal);
  }

  /** Without its place. */
  private toOpening(career: Career): CollectedOpening {
    return {
      sourceId: this.id,
      externalId: String(career.id),
      title: removeEmails(htmlToText(career.title.rendered)),
      company: 'Datec',
      location: '',
      country: COUNTRY,
      remote: false,
      description: removeEmails(htmlToText(career.content.rendered)),
      postedAt: career.date_gmt,
      closesAt: null,
      url: career.link,
      sourceUpdatedAt: career.modified_gmt,
    };
  }
}

function readPlace(html: string): string | null {
  const $ = load(html);
  for (const field of $('.jet-listing-dynamic-field__content').toArray()) {
    const [, place] = PLACE.exec($(field).text().trim()) ?? [];
    if (place) return removeEmails(place);
  }
  return null;
}
