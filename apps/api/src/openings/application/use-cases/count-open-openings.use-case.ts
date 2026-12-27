import type { OpeningRepository } from '../ports/opening-repository.port.js';

/** How many openings of a source are stored as open. */
export class CountOpenOpeningsUseCase {
  constructor(private readonly repository: OpeningRepository) {}

  execute(sourceId: string): Promise<number> {
    return this.repository.countOpen(sourceId);
  }
}
