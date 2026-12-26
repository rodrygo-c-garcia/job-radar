import type {
  FoundOpenings,
  OpeningFilters,
  OpeningReader,
  PageRequest,
} from './opening-reader.js';

/** One page of the stored openings that pass the filters. */
export class ListOpenings {
  constructor(private readonly reader: OpeningReader) {}

  execute(filters: OpeningFilters, page: PageRequest): Promise<FoundOpenings> {
    return this.reader.find(filters, page);
  }
}
