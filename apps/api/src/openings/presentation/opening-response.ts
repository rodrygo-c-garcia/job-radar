import type {
  ListedOpening,
  StoredOpening,
} from '../application/ports/opening-reader.port.js';
import type { SameJobLink } from '../application/same-job.js';

/** An opening in the list. Times are ISO 8601, in UTC. */
export interface OpeningItem {
  id: number;
  sourceId: string;
  externalId: string;
  title: string;
  company: string;
  location: string;
  country: string;
  remote: boolean;
  /** The original posting. */
  url: string;
  postedAt: string;
  closesAt: string | null;
  topic: string;
  acceptedPlace: boolean;
  status: 'open' | 'closed';
  firstSeenAt: string;
  closedAt: string | null;
  /** The other postings of the same job. Empty without any. */
  sameJob: SameJobLink[];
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

export function toItem(
  opening: ListedOpening,
  sameJob: SameJobLink[],
): OpeningItem {
  return {
    id: opening.id,
    sourceId: opening.sourceId,
    externalId: opening.externalId,
    title: opening.title,
    company: opening.company,
    location: opening.location,
    country: opening.country,
    remote: opening.remote,
    url: opening.url,
    postedAt: opening.postedAt.toISOString(),
    closesAt: opening.closesAt?.toISOString() ?? null,
    topic: opening.topic,
    acceptedPlace: opening.acceptedPlace,
    status: opening.closedAt === null ? 'open' : 'closed',
    firstSeenAt: opening.firstSeenAt.toISOString(),
    closedAt: opening.closedAt?.toISOString() ?? null,
    sameJob,
  };
}

export function toDetail(
  opening: StoredOpening,
  sameJob: SameJobLink[],
): OpeningDetail {
  return { ...toItem(opening, sameJob), description: opening.description };
}
