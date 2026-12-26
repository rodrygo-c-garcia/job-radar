import type { OpeningFilters, StoredOpening } from './opening-reader.port.js';

export const OPENING_LOOKUP = Symbol('OPENING_LOOKUP');

/** For the modules that keep something about an opening, by its id. */
export interface OpeningLookup {
  findIds(status: OpeningFilters['status']): Promise<number[]>;

  /** In any order, and without the ids that no opening has. */
  findByIds(ids: readonly number[]): Promise<StoredOpening[]>;
}
