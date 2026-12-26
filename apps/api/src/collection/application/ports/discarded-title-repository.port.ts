export const DISCARDED_TITLE_REPOSITORY = Symbol('DISCARDED_TITLE_REPOSITORY');

/**
 * Openings that a source left out by their address, without reading them. They
 * only measure what the first filter misses.
 */
export interface DiscardedTitleRepository {
  /** Keeps each address once, with the time of the first call that had it. */
  save(sourceId: string, urls: readonly string[], now: Date): Promise<void>;
}
