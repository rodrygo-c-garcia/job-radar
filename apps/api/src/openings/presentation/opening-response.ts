import type {
  ListedOpening,
  StoredOpening,
} from '../application/ports/opening-reader.port.js';
import {
  canBeDoneFromBolivia,
  countriesOf,
  mainCountryOf,
  regionOf,
} from '../application/job-reach.js';
import { findMainCities } from '../application/place-names.js';
import type { SameJobLink } from '../application/same-job.js';
import type { OpeningMark } from '../domain/opening-mark.js';

/** What the candidate thinks of an opening. */
export interface MarkResponse extends Omit<OpeningMark, 'changedAt'> {
  /** Null while it is new. */
  changedAt: string | null;
}

/** Another posting of the same job. */
export interface SameJobResponse extends Omit<SameJobLink, 'postedAt'> {
  /** Null when its source does not say it. */
  postedAt: string | null;
}

/** An opening in the list. Times are ISO 8601, in UTC. */
export interface OpeningItem {
  id: number;
  sourceId: string;
  externalId: string;
  title: string;
  company: string;
  location: string;
  /** ISO 3166-1 alpha-2 code of the job. */
  country: string;
  /** Every country where it is or can be done, with that one. */
  countries: string[];
  /** `latam` when it is remote for several countries of the region. */
  region: 'latam' | null;
  /** Whether the source says as data that it can be done from Bolivia. */
  acceptsBolivia: 'yes' | 'no' | 'unknown';
  remote: boolean;
  /** The original posting. */
  url: string;
  /** Null when the source does not say it. */
  postedAt: string | null;
  closesAt: string | null;
  topic: string;
  acceptedPlace: boolean;
  /** His main cities that the place belongs to: Montero is Santa Cruz. */
  acceptedCities: string[];
  status: 'open' | 'closed';
  /** When job-radar found it. */
  firstSeenAt: string;
  closedAt: string | null;
  /** The same in every posting of its job. */
  mark: MarkResponse;
  /** The other postings of the same job. Empty without any. */
  sameJob: SameJobResponse[];
}

export interface OpeningDetail extends OpeningItem {
  description: string;
}

export interface OpeningsPage {
  items: OpeningItem[];
  total: number;
  limit: number;
  offset: number;
}

export function toMark(mark: OpeningMark): MarkResponse {
  return { ...mark, changedAt: mark.changedAt?.toISOString() ?? null };
}

export function toItem(
  opening: ListedOpening,
  mark: OpeningMark,
  sameJob: SameJobLink[],
): OpeningItem {
  return {
    id: opening.id,
    sourceId: opening.sourceId,
    externalId: opening.externalId,
    title: opening.title,
    company: opening.company,
    location: opening.location,
    country: mainCountryOf(opening),
    countries: countriesOf(opening),
    region: regionOf(opening),
    acceptsBolivia: canBeDoneFromBolivia(opening.acceptedFrom),
    remote: opening.remote,
    url: opening.url,
    postedAt: opening.postedAt?.toISOString() ?? null,
    closesAt: opening.closesAt?.toISOString() ?? null,
    topic: opening.topic,
    acceptedPlace: opening.acceptedPlace,
    acceptedCities: findMainCities(opening),
    status: opening.closedAt === null ? 'open' : 'closed',
    firstSeenAt: opening.firstSeenAt.toISOString(),
    closedAt: opening.closedAt?.toISOString() ?? null,
    mark: toMark(mark),
    sameJob: sameJob.map((twin) => ({
      ...twin,
      postedAt: twin.postedAt?.toISOString() ?? null,
    })),
  };
}

export function toDetail(
  opening: StoredOpening,
  mark: OpeningMark,
  sameJob: SameJobLink[],
): OpeningDetail {
  return {
    ...toItem(opening, mark, sameJob),
    description: opening.description,
  };
}
