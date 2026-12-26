import type {
  OpeningReader,
  StoredOpening,
} from '../ports/opening-reader.port.js';

/** One stored opening, or null when no opening has that id. */
export class GetOpeningUseCase {
  constructor(private readonly reader: OpeningReader) {}

  execute(id: number): Promise<StoredOpening | null> {
    return this.reader.findById(id);
  }
}
