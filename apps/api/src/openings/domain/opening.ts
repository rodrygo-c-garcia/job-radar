import type { OpeningTopic } from './opening-topic.js';

/** What a source publishes about an opening. */
export interface PublishedOpening {
  /** Unique only inside its source. */
  externalId: string;
  title: string;
  company: string;
  /** City or place, as published. */
  location: string;
  /** ISO 3166-1 alpha-2 code. */
  country: string;
  /**
   * From where a job can be done, only when the source says it as data: ISO
   * codes, `latam` for all the region or `world`.
   */
  acceptedFrom?: string[];
  /**
   * Only from a source whose jobs have to be in Spanish: the language that it
   * says, or `unknown`. The text goes first.
   */
  language?: 'es' | 'other' | 'unknown';
  /** Remote flag of the source. */
  remote: boolean;
  description: string;
  /** When it was published. Null when the source does not say it. */
  postedAt: Date | null;
  /** Last moment to apply. Null when the source does not publish it. */
  closesAt: Date | null;
  url: string;
  /** Last change of the opening, for the sources that say it. */
  sourceUpdatedAt?: Date;
}

/** An opening as job-radar keeps it. Its source and external id identify it. */
export interface Opening extends Omit<PublishedOpening, 'language'> {
  sourceId: string;
  topic: OpeningTopic;
  /** Also its language, when its source needs it to be Spanish. */
  acceptedPlace: boolean;
  firstSeenAt: Date;
  /** Null while the opening is open. */
  closedAt: Date | null;
}
