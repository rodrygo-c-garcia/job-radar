import type { OpeningRepository } from './opening-repository.js';

/** How many openings of a source are stored as open. */
export class CountOpenOpenings {
  constructor(private readonly repository: OpeningRepository) {}

  execute(sourceId: string): Promise<number> {
    return this.repository.countOpen(sourceId);
  }
}
