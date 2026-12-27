import type { OpeningChanges } from '../../src/openings/domain/opening-changes.js';
import type { Opening } from '../../src/openings/domain/opening.js';
import type { OpeningRepository } from '../../src/openings/application/ports/opening-repository.port.js';

/** Stands for the database in the unit tests of `openings` and `collection`. */
export class InMemoryOpenings implements OpeningRepository {
  private readonly openings = new Map<string, Opening>();

  update(
    sourceId: string,
    findChanges: (stored: Opening[]) => OpeningChanges,
  ): Promise<OpeningChanges> {
    const changes = findChanges(this.ofSource(sourceId));
    for (const opening of Object.values(changes).flat()) {
      this.openings.set(`${opening.sourceId}/${opening.externalId}`, opening);
    }
    return Promise.resolve(changes);
  }

  findBySource(sourceId: string): Promise<Opening[]> {
    return Promise.resolve(this.ofSource(sourceId));
  }

  countOpen(sourceId: string): Promise<number> {
    const open = this.ofSource(sourceId).filter(
      (opening) => opening.closedAt === null,
    );
    return Promise.resolve(open.length);
  }

  ofSource(sourceId: string): Opening[] {
    return this.all().filter((opening) => opening.sourceId === sourceId);
  }

  all(): Opening[] {
    return [...this.openings.values()];
  }
}
