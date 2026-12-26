import type { OpeningReader, StoredOpening } from './opening-reader.js';

/** One stored opening, or null when no opening has that id. */
export class GetOpening {
  constructor(private readonly reader: OpeningReader) {}

  execute(id: number): Promise<StoredOpening | null> {
    return this.reader.findById(id);
  }
}
