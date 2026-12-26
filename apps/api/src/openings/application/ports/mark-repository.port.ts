import type { MarkChange } from '../../domain/opening-mark.js';

export const MARK_REPOSITORY = Symbol('MARK_REPOSITORY');

/** The last change of the mark of an opening, also when it was an undo. */
export interface StoredMark extends MarkChange {
  openingId: number;
}

/** Apart from the openings, so no read of a source can touch it. */
export interface MarkRepository {
  /** In any order, and without the openings that were never marked. */
  find(openingIds: readonly number[]): Promise<StoredMark[]>;

  /** Replaces the ones of these openings: all of them or none. */
  save(marks: readonly StoredMark[]): Promise<void>;

  /** Like `save`, but an opening keeps its mark when that is not older. */
  saveNewer(marks: readonly StoredMark[]): Promise<void>;
}
