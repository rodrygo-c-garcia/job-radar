/** An opening as a source publishes it, in the shape every source shares. */
export interface CollectedOpening {
  sourceId: string;
  /** Unique only inside its source. */
  externalId: string;
  title: string;
  company: string;
  /** City or place, as published. */
  location: string;
  /** ISO 3166-1 alpha-2 code, given by the source. */
  country: string;
  /**
   * From where a job can be done, only when the source says it as data and not
   * with words: ISO codes, `latam` for all the region or `world`. The one of an
   * office has its countries.
   */
  acceptedFrom?: string[];
  /**
   * Only from a source of other countries, whose jobs have to be in Spanish: the
   * language that it says, or `unknown`. The text goes first.
   */
  language?: 'es' | 'other' | 'unknown';
  /**
   * What the category of the job in its site is about, only when the site has it
   * as data. The words go first.
   */
  category?: 'development' | 'data';
  remote: boolean;
  /** Plain text, with line breaks between paragraphs and list items. */
  description: string;
  /** When it was published. Null when the source does not say it. */
  postedAt: Date | null;
  /** Null when the source does not publish it. */
  closesAt: Date | null;
  url: string;
  /** Last change of the opening, only from the sources that say it. */
  sourceUpdatedAt?: Date;
}

/** Token of the list of sources. The end-to-end tests replace it. */
export const JOB_SOURCES = Symbol('JOB_SOURCES');

export interface JobSource {
  readonly id: string;
  /** For people, such as the address of its site. */
  readonly name: string;
  /** The page of its jobs for people, when it is not `https://<name>`. */
  readonly url?: string;
  /** ISO 3166-1 alpha-2 code. Null for a site of several countries. */
  readonly country: string | null;

  /**
   * Returns every open position of the source. Rejects with SourceReadError
   * when the read fails or is incomplete, so an empty list always means that
   * the source has no openings.
   *
   * The signal says that the app is stopping. A source that takes long should
   * then reject at once with ReadStoppedError. A short one can ignore it.
   */
  fetchOpenings(signal?: AbortSignal): Promise<CollectedOpening[]>;
}

export class SourceReadError extends Error {
  override readonly name = 'SourceReadError';

  constructor(
    readonly sourceId: string,
    reason: string,
    options?: ErrorOptions,
  ) {
    super(`${sourceId}: ${reason}`, options);
  }
}

/** The read ended early because the app is stopping. The source did not fail. */
export class ReadStoppedError extends Error {
  override readonly name = 'ReadStoppedError';

  constructor(readonly sourceId: string) {
    super(`${sourceId}: the read was stopped`);
  }
}
