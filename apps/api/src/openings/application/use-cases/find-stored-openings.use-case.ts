import type { Opening } from '../../domain/opening.js';
import type { OpeningRepository } from '../ports/opening-repository.port.js';

/** Everything stored of a source, so it can avoid reading it again. */
export class FindStoredOpeningsUseCase {
  constructor(private readonly repository: OpeningRepository) {}

  /** Open and closed openings. */
  execute(sourceId: string): Promise<Opening[]> {
    return this.repository.findBySource(sourceId);
  }
}
