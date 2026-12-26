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
  remote: boolean;
  /** Plain text, with line breaks between paragraphs and list items. */
  description: string;
  postedAt: Date;
  /** Null when the source does not publish it. */
  closesAt: Date | null;
  url: string;
}

export interface JobSource {
  readonly id: string;
  /** For people, such as the address of its site. */
  readonly name: string;

  /**
   * Returns every open position of the source. Rejects with SourceReadError
   * when the read fails or is incomplete, so an empty list always means that
   * the source has no openings.
   */
  fetchOpenings(): Promise<CollectedOpening[]>;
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
