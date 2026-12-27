const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/** All the limits of the requests to the AI. */
export const ATTEMPT_LIMITS = {
  /**
   * What is waited before each new attempt, since the latest one. An opening
   * has one attempt more than waits, because the first has none. When the
   * service fails everything waits, and the last wait repeats until it works.
   */
  waitsMs: [MINUTE_MS, 10 * MINUTE_MS, HOUR_MS],
  /**
   * An attempt counts for its opening on its day and this time after it, so
   * nothing stays without an analysis for ever.
   */
  rememberedMs: 3 * 24 * HOUR_MS,
  /** What everything waits when no opening can work until somebody acts. */
  settingsWaitMs: HOUR_MS,
  /** A barrier against a mistake of ours. */
  maxPerDay: 100,
  /** Where the days start. */
  timeZone: 'America/La_Paz',
} as const;

/**
 * How a request ended. `unfinished` has no result: it is being made, or the app
 * stopped or the database failed before the result was saved.
 */
export type AttemptResult =
  'unfinished' | 'read' | 'temporary' | 'settings' | 'invalid' | 'refused';

export interface PastAttempt {
  result: AttemptResult;
  attemptedAt: Date;
}

/**
 * The results that say that the service works. A failure of the settings says
 * nothing: Google may refuse the key without trying to read.
 */
export const WORKING_RESULTS = ['read', 'invalid', 'refused'] as const;

/** How many more an opening can have, from the ones with the same versions. */
export function attemptsLeft(
  attempts: readonly PastAttempt[],
  now: Date,
): number {
  // It is about the text, which is still the same.
  if (attempts.some(({ result }) => result === 'refused')) return 0;
  const max = ATTEMPT_LIMITS.waitsMs.length + 1;
  return Math.max(max - countedTimes(attempts, now).length, 0);
}

/** Whether an opening can be asked for now. */
export function canBeTried(
  attempts: readonly PastAttempt[],
  now: Date,
): boolean {
  if (attemptsLeft(attempts, now) === 0) return false;
  const times = countedTimes(attempts, now);
  const wait = ATTEMPT_LIMITS.waitsMs[times.length - 1];
  return wait === undefined || now.getTime() - Math.max(...times) >= wait;
}

/** When the attempts that count for the opening were made. */
function countedTimes(attempts: readonly PastAttempt[], now: Date): number[] {
  const since = startOfDay(now).getTime() - ATTEMPT_LIMITS.rememberedMs;
  return attempts
    .filter((one) => !isOutside(one))
    .map(({ attemptedAt }) => attemptedAt.getTime())
    .filter((time) => time >= since);
}

/** Failures of the service or the settings, which are not of the opening. */
export function outsideFailures(attempts: readonly PastAttempt[]): number {
  return attempts.filter(isOutside).length;
}

function isOutside({ result }: PastAttempt): boolean {
  return result === 'temporary' || result === 'settings';
}

/**
 * What every opening waits after the latest temporary failure, from the
 * attempts since the last one with a result of `WORKING_RESULTS`.
 */
export function serviceWaitMs(sinceWorked: readonly PastAttempt[]): number {
  const { waitsMs } = ATTEMPT_LIMITS;
  const failures = sinceWorked.filter(isTemporary).length;
  return failures === 0 ? 0 : (waitsMs[failures - 1] ?? Math.max(...waitsMs));
}

export function isServiceReady(
  sinceWorked: readonly PastAttempt[],
  now: Date,
): boolean {
  const times = sinceWorked
    .filter(isTemporary)
    .map(({ attemptedAt }) => attemptedAt.getTime());
  return now.getTime() - Math.max(...times) >= serviceWaitMs(sinceWorked);
}

function isTemporary({ result }: PastAttempt): boolean {
  return result === 'temporary';
}

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: ATTEMPT_LIMITS.timeZone,
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Midnight in La Paz. Bolivia does not change its clocks. */
export function startOfDay(now: Date): Date {
  const [hour = 0, minute = 0, second = 0] = clock
    .format(now)
    .split(':')
    .map(Number);
  const elapsed =
    ((hour * 60 + minute) * 60 + second) * 1000 + now.getUTCMilliseconds();
  return new Date(now.getTime() - elapsed);
}
