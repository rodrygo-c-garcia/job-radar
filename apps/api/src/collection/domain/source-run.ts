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
}

/** About one day with four runs a day. */
const EMPTY_ANSWERS_TO_BELIEVE = 4;

// The functions below get the status of the earlier runs of the same source,
// oldest first. They need the last `ok` run and the ones after it.

/** Whether a successful read can be registered, or is a suspicious zero. */
export function statusOfRead(
  { found, open }: ReadCount,
  earlier: readonly RunStatus[],
): 'ok' | 'empty' {
  if (found > 0 || open === 0) return 'ok';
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
