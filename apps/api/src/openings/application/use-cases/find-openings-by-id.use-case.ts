import type { OpeningLookup } from '../ports/opening-lookup.port.js';
import type { StoredOpening } from '../ports/opening-reader.port.js';

/** The openings with those ids, in any order. The unknown ids are left out. */
export class FindOpeningsByIdUseCase {
  constructor(private readonly openings: OpeningLookup) {}

  execute(ids: readonly number[]): Promise<StoredOpening[]> {
    return this.openings.findByIds(ids);
  }
}
