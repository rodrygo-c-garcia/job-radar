import type {
  ListedOpening,
  StoredOpening,
} from '../application/ports/opening-reader.port.js';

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

export function toItem(opening: ListedOpening): OpeningItem {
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
  };
}

export function toDetail(opening: StoredOpening): OpeningDetail {
  return { ...toItem(opening), description: opening.description };
}
