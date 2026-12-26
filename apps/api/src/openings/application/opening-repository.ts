import type { OpeningChanges } from '../domain/opening-changes.js';
import type { Opening } from '../domain/opening.js';

export interface OpeningRepository {
  /** Every opening of the source, open or closed. */
  findBySource(sourceId: string): Promise<Opening[]>;

  /**
   * Saves every change or none. Rejects when an added opening is already
   * stored, so two reads at once cannot both report it as new.
   */
  save(changes: OpeningChanges): Promise<void>;
}
