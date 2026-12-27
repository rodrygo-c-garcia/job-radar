import type { RunStatus } from './source-run.js';

/** When the sources are collected: at these hours, on the clock of the zone. */
export const COLLECTION_SCHEDULE = {
  timeZone: 'America/La_Paz',
  hours: [7, 11, 15, 19],
  /** Failed runs of a source before it waits for the next scheduled time. */
  maxAttempts: 3,
} as const;

const HOUR_MS = 60 * 60 * 1000;
const DAY_HOURS = 24;

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: COLLECTION_SCHEDULE.timeZone,
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/**
 * The latest scheduled time that is not after `now`. It goes back from `now`
 * on the clock, which is right because Bolivia does not change its clocks.
 */
export function lastScheduledTime(now: Date): Date {
  const [hour = 0, minute = 0, second = 0] = clock
    .format(now)
    .split(':')
    .map(Number);
  const { hours } = COLLECTION_SCHEDULE;
  const scheduled =
    hours.findLast((time) => time <= hour) ?? Math.max(...hours) - DAY_HOURS;
  const elapsed =
    (hour - scheduled) * HOUR_MS +
    (minute * 60 + second) * 1000 +
    now.getUTCMilliseconds();
  return new Date(now.getTime() - elapsed);
}

/** The first scheduled time after `now`. */
export function nextScheduledTime(now: Date): Date {
  const last = lastScheduledTime(now).getTime();
  let next = last + HOUR_MS;
  while (lastScheduledTime(new Date(next)).getTime() === last) next += HOUR_MS;
  return new Date(next);
}

/**
 * Whether a source has to be collected, from the status of its runs since the
 * latest scheduled time. A failed one is tried again, because a computer that
 * wakes up may still have no network.
 */
export function isDue(statuses: readonly RunStatus[]): boolean {
  return (
    statuses.length < COLLECTION_SCHEDULE.maxAttempts &&
    statuses.every((status) => status === 'failed')
  );
}
