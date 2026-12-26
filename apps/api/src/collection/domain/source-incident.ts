import {
  COLLECTION_SCHEDULE,
  lastScheduledTime,
} from './collection-schedule.js';
import { countsForSchedule, type RunStatus } from './source-run.js';

/** What an incident needs to know about a run of the history. */
export interface PastRun {
  /** Unique, and higher in the later runs. */
  id: number;
  startedAt: Date;
  status: RunStatus;
  isManual: boolean;
}

/** `failed`: it cannot be collected. `empty`: it suddenly has no openings. */
export type SourceProblem = Exclude<RunStatus, 'ok'>;

/** A source that is down, from its first run that was not `ok`. */
export interface SourceIncident {
  /** Id of that first run, so it is the same while the incident lasts. */
  id: number;
  startedAt: Date;
  /** The latest one, when it had both. */
  problem: SourceProblem;
}

/**
 * The incident of a source that is down now: since its last `ok` run it had an
 * `empty` run or every failed attempt of one scheduled time. A failure alone
 * can be a computer that wakes up without network, so it is not one yet.
 *
 * Gets the last `ok` run of the source and the ones after it, oldest first.
 * The ones before `watchedSince` are too old to say how it is: the source was
 * off, and nobody knows what happened meanwhile.
 */
export function findIncident(
  runs: readonly PastRun[],
  watchedSince: Date | null = null,
): SourceIncident | null {
  const sinceOk = runs
    .slice(runs.findLastIndex(({ status }) => status === 'ok') + 1)
    .filter(
      (run) =>
        countsForSchedule(run) &&
        (watchedSince === null || run.startedAt >= watchedSince),
    );
  let problem: SourceProblem | null = null;
  let scheduled: number | null = null;
  let failures = 0;
  for (const { startedAt, status } of sinceOk) {
    if (status === 'empty') {
      problem = 'empty';
      continue;
    }
    const time = lastScheduledTime(startedAt).getTime();
    failures = time === scheduled ? failures + 1 : 1;
    scheduled = time;
    if (failures >= COLLECTION_SCHEDULE.maxAttempts) problem = 'failed';
  }
  const [first] = sinceOk;
  if (!first || !problem) return null;
  return { id: first.id, startedAt: first.startedAt, problem };
}
