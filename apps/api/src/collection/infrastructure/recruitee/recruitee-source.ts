import { findCountries } from '../../../openings/application/place-names.js';
import type {
  CollectedOpening,
  JobSource,
} from '../../application/ports/job-source.port.js';
import { htmlToText } from '../html-to-text.js';
import { requestList, untilStopped } from '../job-pages.js';
import { readJson } from '../read-json.js';
import { removeEmails } from '../remove-emails.js';
import { SiteClient, type SiteClientOptions } from '../site-client.js';
import type { RecruiteeCompany } from './recruitee-companies.js';
import {
  type RecruiteeOffer,
  recruiteeOffersSchema,
} from './recruitee-offers.schema.js';

/**
 * Reads the openings of one company from the public list that Recruitee has for
 * the sites of its customers. One request gives them all, with their texts.
 */
export class RecruiteeSource implements JobSource {
  readonly id: string;
  readonly name: string;
  readonly country: string | null;
  private readonly namesEveryCountry: boolean;
  private readonly site: SiteClient;

  constructor(company: RecruiteeCompany, options: SiteClientOptions = {}) {
    this.id = `recruitee:${company.account}`;
    this.name = `${company.account}.recruitee.com`;
    this.country = company.country;
    this.namesEveryCountry = company.namesEveryCountry ?? false;
    this.site = new SiteClient(options);
  }

  async fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]> {
    const offers = await untilStopped(
      this.id,
      () => this.readOffers(signal),
      signal,
    );
    return offers.map((offer) => this.toOpening(offer));
  }

  private readOffers(signal?: AbortSignal): Promise<RecruiteeOffer[]> {
    return requestList(
      this.site,
      {
        sourceId: this.id,
        what: 'the list',
        url: `https://${this.name}/api/offers/`,
        read: readPublished,
      },
      signal,
    );
  }

  private toOpening(offer: RecruiteeOffer): CollectedOpening {
    return {
      sourceId: this.id,
      externalId: String(offer.id),
      title: removeEmails(offer.title.trim()),
      company: offer.company_name.trim(),
      ...reachOf(offer, this.namesEveryCountry),
      // The site does not say it.
      language: this.country === null ? 'unknown' : undefined,
      description: removeEmails(textOf(offer)),
      postedAt: offer.published_at,
      closesAt: offer.close_at ?? null,
      url: offer.careers_url,
    };
  }
}

/** What the standard keeps for a country that is not known. */
const UNKNOWN_COUNTRY = 'ZZ';

/** Where a job is and who can take it, by the data of the site. */
function reachOf(
  offer: RecruiteeOffer,
  namesEveryCountry: boolean,
): Pick<CollectedOpening, 'location' | 'country' | 'acceptedFrom' | 'remote'> {
  const { remote, locations, country_code } = offer;
  const codes = [
    ...new Set([
      country_code,
      ...locations.flatMap((place) => countryOf(place) ?? []),
    ]),
  ].toSorted();
  const isInBolivia = codes.includes('BO');
  const isKnown =
    locations.every(countryOf) && !codes.includes(UNKNOWN_COUNTRY);
  // An office is only for its countries, and in Bolivia its city decides.
  const saysWhoIsAccepted = remote
    ? isInBolivia || (namesEveryCountry && isKnown)
    : isKnown && !isInBolivia;
  return {
    remote,
    // The places of a remote job can be not the only ones where it can be done:
    // many of Join Ready in Chile and Peru say "100% remoto LATAM" in their text. So they do
    // not leave it out, and the AI reads them with the text.
    location: remote ? 'Remote' : placesOf(offer),
    // A remote job of another country is not of Bolivia because it accepts it.
    country: isInBolivia && !remote ? 'BO' : country_code,
    acceptedFrom: saysWhoIsAccepted ? codes : undefined,
  };
}

/** By its name when it has no code. Undefined for a place without a country. */
function countryOf({
  country,
  country_code: code,
}: RecruiteeOffer['locations'][number]): string | undefined {
  if (code || !country?.trim()) return code ?? undefined;
  return findCountries(country)[0] ?? UNKNOWN_COUNTRY;
}

function placesOf({ locations }: RecruiteeOffer): string {
  const places = locations.map(({ city, country }) =>
    [city, country].filter(Boolean).join(', '),
  );
  return removeEmails([...new Set(places)].filter(Boolean).join(' / '));
}

/** All that the site says of a job, which the AI reads as one plain text. */
function textOf(offer: RecruiteeOffer): string {
  const facts = [
    ['Modalidad', modeOf(offer)],
    ['Lugares del aviso', placesOf(offer)],
  ].flatMap(([label, value]) => (value ? `${label}: ${value}` : []));
  return [
    facts.join('\n'),
    htmlToText(offer.description ?? ''),
    htmlToText(offer.requirements ?? ''),
  ]
    .filter(Boolean)
    .join('\n\n');
}

function modeOf({ remote, hybrid, on_site }: RecruiteeOffer): string {
  if (remote) return 'Remoto';
  if (hybrid) return 'Híbrido';
  return on_site ? 'Presencial' : '';
}

/** The public list has only published jobs, so none at all is a new status. */
function readPublished(body: string): RecruiteeOffer[] {
  const { offers } = readJson(body, recruiteeOffersSchema);
  const published = offers.filter(({ status }) => status === 'published');
  if (offers.length > 0 && published.length === 0) {
    throw new Error('has no published job among its offers');
  }
  return published;
}
