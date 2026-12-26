export const MARK_STATUSES = [
  'new',
  'seen',
  'interested',
  'discarded',
  'applied',
] as const;

export type MarkStatus = (typeof MARK_STATUSES)[number];

/** The longest reason to discard an opening, in characters. */
export const MAX_REASON_LENGTH = 500;

/** Something the candidate said of an opening. An undo says `new`. */
export interface MarkChange {
  status: MarkStatus;
  /** Why it was discarded. Null in any other status. */
  reason: string | null;
  changedAt: Date;
}

/** What the candidate thinks of an opening. No source knows it. */
export interface OpeningMark extends Omit<MarkChange, 'changedAt'> {
  /** Null while it is new. */
  changedAt: Date | null;
}

/**
 * The most recent of the changes of a job, which speaks for all its postings.
 * An undo counts, so an older mark of another posting does not come back.
 */
export function latestChange<T extends MarkChange>(
  changes: readonly T[],
): T | undefined {
  return changes.reduce<T | undefined>(
    (latest, one) =>
      latest && latest.changedAt >= one.changedAt ? latest : one,
    undefined,
  );
}

/** The mark after a change. One that was undone is as if nobody touched it. */
export function markOf(change: MarkChange | undefined): OpeningMark {
  if (!change || change.status === 'new') {
    return { status: 'new', reason: null, changedAt: null };
  }
  const { status, reason, changedAt } = change;
  return { status, reason, changedAt };
}
