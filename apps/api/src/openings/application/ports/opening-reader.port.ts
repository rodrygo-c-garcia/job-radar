import type { OpeningTopic } from '../../domain/opening-topic.js';
import type { Opening } from '../../domain/opening.js';

/** The days of the filters start and end at midnight in this zone. */
export const OPENINGS_TIME_ZONE = 'America/La_Paz';

/** An opening with the id that the database gave it. */
export interface StoredOpening extends Opening {
  id: number;
}

/** An opening in a list. A description is long, so only a detail has it. */
export type ListedOpening = Omit<StoredOpening, 'description'>;

/**
 * An opening must pass every filter given. Without a publication date, the
 * filters and the order use the day it was found.
 */
export interface OpeningFilters {
  status: 'open' | 'closed' | 'all';
  /** Any of these. Without ids nothing passes. */
  ids?: readonly number[];
  /** Any of these. */
  topics?: readonly OpeningTopic[];
  /** Whether its place passed the filter when it was last read. */
  acceptedPlace?: boolean;
  /** Part of the published place, whatever its case and accents. */
  city?: string;
  /** First posting day, as YYYY-MM-DD. */
  from?: string;
  /** Last posting day, included, as YYYY-MM-DD. */
  to?: string;
}

export interface PageRequest {
  limit: number;
  offset: number;
}

export interface FoundOpenings {
  /** One page, newest posting first. With equal dates, highest id first. */
  items: ListedOpening[];
  /** How many openings pass the filters, in every page. */
  total: number;
}

export const OPENING_READER = Symbol('OPENING_READER');

/** Only reads. `OpeningRepository` is the one that changes the openings. */
export interface OpeningReader {
  /** Without a page it gives every opening that passes the filters. */
  find(filters: OpeningFilters, page?: PageRequest): Promise<FoundOpenings>;

  findById(id: number): Promise<StoredOpening | null>;
}
