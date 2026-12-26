import type {
  FoundOpenings,
  OpeningFilters,
  OpeningReader,
  PageRequest,
} from '../ports/opening-reader.port.js';

/** The stored openings that pass the filters, or only one page of them. */
export class ListOpeningsUseCase {
  constructor(private readonly reader: OpeningReader) {}

  execute(filters: OpeningFilters, page?: PageRequest): Promise<FoundOpenings> {
    return this.reader.find(filters, page);
  }
}
