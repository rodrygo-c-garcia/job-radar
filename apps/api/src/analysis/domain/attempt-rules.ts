const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/** All the limits of the requests to the AI. */
export const ATTEMPT_LIMITS = {
  /**
   * What an opening waits before each new attempt, since the latest one. The
   * first attempt has no wait, so there is one more than waits.
   */
  waitsMs: [MINUTE_MS, 10 * MINUTE_MS, HOUR_MS],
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

/** How many more an opening can have, from the ones with the same versions. */
export function attemptsLeft(attempts: readonly PastAttempt[]): number {
  if (attempts.some(({ result }) => result === 'refused')) return 0;
  const max = ATTEMPT_LIMITS.waitsMs.length + 1;
  return Math.max(max - attempts.filter(isOfTheOpening).length, 0);
}

/** Whether an opening can be asked for now. */
export function canBeTried(
  attempts: readonly PastAttempt[],
  now: Date,
): boolean {
  if (attemptsLeft(attempts) === 0) return false;
  const times = attempts
    .filter(isOfTheOpening)
    .map(({ attemptedAt }) => attemptedAt.getTime());
  const wait = ATTEMPT_LIMITS.waitsMs[times.length - 1];
  return wait === undefined || now.getTime() - Math.max(...times) >= wait;
}

/** A failure of the settings says nothing about the opening. */
function isOfTheOpening({ result }: PastAttempt): boolean {
  return result !== 'settings';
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
