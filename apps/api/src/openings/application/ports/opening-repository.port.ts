import type { OpeningChanges } from '../../domain/opening-changes.js';
import type { Opening } from '../../domain/opening.js';

export const OPENING_REPOSITORY = Symbol('OPENING_REPOSITORY');

export interface OpeningRepository {
  /**
   * Gives `findChanges` every opening of the source, open or closed, and saves
   * the changes it returns: all of them or none. Two updates of the same source
   * never overlap, so the second one gets what the first one saved. Rejects
   * when an added opening is already stored.
   */
  update(
    sourceId: string,
    findChanges: (stored: Opening[]) => OpeningChanges,
  ): Promise<OpeningChanges>;

  /** Every opening of the source, open or closed. */
  findBySource(sourceId: string): Promise<Opening[]>;

  countOpen(sourceId: string): Promise<number>;
}
