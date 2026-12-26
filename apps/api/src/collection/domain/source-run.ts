/**
 * - `ok`: the openings of the source were registered.
 * - `failed`: the read or the registration failed.
 * - `empty`: the source suddenly had no openings, so nothing was registered.
 */
export type RunStatus = 'ok' | 'failed' | 'empty';

/** One attempt to collect a source. Only an `ok` run changes the openings. */
export interface SourceRun {
  sourceId: string;
  startedAt: Date;
  finishedAt: Date;
  status: RunStatus;
  /** Openings in the answer of the source. Zero when it could not be read. */
  found: number;
  added: number;
  updated: number;
  closed: number;
  reopened: number;
  /** Null unless the run failed. */
  error: string | null;
  /** The candidate asked for it, instead of the schedule. */
  isManual: boolean;
}

/**
 * An incident starts with the first run that is not `ok` and ends with the
 * next `ok` one. Null when the run neither starts nor ends one.
 */
export type IncidentChange = 'started' | 'ended' | null;

export interface ReadCount {
  /** Openings in the answer of the source. */
  found: number;
  /** Openings of the source stored as open before this read. */
  open: number;
  isManual?: boolean;
}

/**
 * A read by hand that goes wrong changes nothing: the schedule still makes its
 * visit and its attempts, and no warning nor closing comes from it. A good one
 * is as good as any other.
 */
export function countsForSchedule({
  status,
  isManual,
}: Pick<SourceRun, 'status' | 'isManual'>): boolean {
  return !isManual || status === 'ok';
}

/**
 * Whether a run says how the source is now. One before `watchedSince` is too
 * old: the source was off, and nobody knows what happened meanwhile.
 */
export function countsSince(
  run: Pick<SourceRun, 'status' | 'isManual' | 'startedAt'>,
  watchedSince: Date | null = null,
): boolean {
  return (
    countsForSchedule(run) &&
    (watchedSince === null || run.startedAt >= watchedSince)
  );
}

/** About one day with four runs a day. */
const EMPTY_ANSWERS_TO_BELIEVE = 4;

// The functions below get the status of the earlier runs of the same source,
// oldest first, only the ones that count for the schedule. They need the last
// `ok` run and the ones after it.

/**
 * Whether a successful read can be registered, or is a suspicious zero. Gets
 * only the earlier runs since the source was turned on or off.
 */
export function statusOfRead(
  { found, open, isManual = false }: ReadCount,
  earlier: readonly RunStatus[],
): 'ok' | 'empty' {
  if (found > 0 || open === 0) return 'ok';
  // Four of them can fit in one hour, and that proves nothing.
  if (isManual) return 'empty';
  const sinceOk = earlier.slice(earlier.lastIndexOf('ok') + 1);
  const empty = sinceOk.filter((status) => status === 'empty').length + 1;
  return empty >= EMPTY_ANSWERS_TO_BELIEVE ? 'ok' : 'empty';
}

export function isFirstOkRun(
  status: RunStatus,
  earlier: readonly RunStatus[],
): boolean {
  return status === 'ok' && !earlier.includes('ok');
}

export function findIncidentChange(
  status: RunStatus,
  earlier: readonly RunStatus[],
): IncidentChange {
  // Without earlier runs there is no incident to end.
  const wasOk = (earlier.at(-1) ?? 'ok') === 'ok';
  const isOk = status === 'ok';
  if (wasOk === isOk) return null;
  return isOk ? 'ended' : 'started';
}
