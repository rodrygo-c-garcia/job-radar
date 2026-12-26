import type { OpeningLookup } from '../ports/opening-lookup.port.js';
import type { OpeningFilters } from '../ports/opening-reader.port.js';

/** The ids of the openings with a status, so another module can filter by it. */
export class FindOpeningIdsUseCase {
  constructor(private readonly openings: OpeningLookup) {}

  execute(status: OpeningFilters['status']): Promise<number[]> {
    return this.openings.findIds(status);
  }
}
