import type { AlertLevel, JobMatch } from './job-match.js';

/** How long an opening waits for its score before it goes out without one. */
const PATIENCE_MS = 30 * 60_000;
/**
 * The same for the first read of a source, which can have more openings than
 * the analysis reads in a day.
 */
const FIRST_READ_PATIENCE_MS = 48 * 60 * 60_000;

/** What is known of an opening from its analysis. */
export interface AnalyzedOpening {
  firstSeenAt: Date;
  /** Of an analysis that is up to date. Null without one. */
  match: JobMatch | null;
  /**
   * For one without a match, since when the analysis can read it. Null when
   * nothing is going to read it, because the analysis is off.
   */
  unreadSince: Date | null;
  /** Whether the analysis can still read it, today or another day. */
  hasRequestsLeft: boolean;
}

export type AlertDecision =
  | { kind: 'alert'; match: (JobMatch & { level: AlertLevel }) | null }
  /** Its analysis can still arrive. */
  | { kind: 'wait' }
  /** Its score is low. It can rise later. */
  | { kind: 'silent' };

/**
 * What to do now with a job that was not told yet, which can have an opening
 * in each source. The analysis of any of them is good, because they are the
 * same job, and the best one wins: a good job must not be hidden. One of the
 * first read of its sources can wait longer.
 */
export function decideAlert(
  job: readonly AnalyzedOpening[],
  now: Date,
  { isFirstRead = false }: { isFirstRead?: boolean } = {},
): AlertDecision {
  const [best] = job
    .flatMap(({ match }) => match ?? [])
    .toSorted((one, other) => other.score - one.score);
  if (best) {
    const { level } = best;
    if (level === 'low') return { kind: 'silent' };
    return { kind: 'alert', match: { ...best, level } };
  }
  return job.every((opening) => isWaiting(opening, now)) ||
    (isFirstRead && isWaitingLong(job, now))
    ? { kind: 'wait' }
    : { kind: 'alert', match: null };
}

/**
 * The time counts since the opening was first seen. When it was already older
 * than that when the analysis could read it, it counts since then. Otherwise
 * all the stored ones would go out at once when the analysis is turned on, the
 * profile changes or a posting is edited, just before their score arrives.
 */
function isWaiting(
  { firstSeenAt, unreadSince }: AnalyzedOpening,
  now: Date,
): boolean {
  if (!unreadSince) return false;
  const wasOld = unreadSince.getTime() - firstSeenAt.getTime() > PATIENCE_MS;
  const since = wasOld ? unreadSince : firstSeenAt;
  return now.getTime() - since.getTime() < PATIENCE_MS;
}

/**
 * Only while the analysis can read any of them. The time counts since the first
 * one was seen, which is stored, so a restart never makes it longer.
 */
function isWaitingLong(job: readonly AnalyzedOpening[], now: Date): boolean {
  const seenAt = Math.min(...job.map((one) => one.firstSeenAt.getTime()));
  return (
    job.some((one) => one.unreadSince && one.hasRequestsLeft) &&
    now.getTime() - seenAt < FIRST_READ_PATIENCE_MS
  );
}
