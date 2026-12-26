import { describe, expect, it } from 'vitest';
import {
  type AttemptResult,
  attemptsLeft,
  canBeTried,
  isServiceReady,
  outsideFailures,
  serviceWaitMs,
  startOfDay,
} from './attempt-rules.js';

const NOW = new Date('2026-03-10T12:00:00Z');
const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

const ago = (ms: number, result: AttemptResult = 'invalid') => ({
  result,
  attemptedAt: new Date(NOW.getTime() - ms),
});

describe('canBeTried', () => {
  it('lets the first attempt happen at once', () => {
    expect(canBeTried([], NOW)).toBe(true);
  });

  it.each([
    ['1 minute', [], MINUTE_MS],
    ['10 minutes', [ago(2 * HOUR_MS)], 10 * MINUTE_MS],
    ['1 hour', [ago(2 * HOUR_MS), ago(3 * HOUR_MS)], HOUR_MS],
  ])('waits %s since the latest attempt', (_, before, wait) => {
    // In any order.
    expect(canBeTried([ago(wait), ...before], NOW)).toBe(true);
    expect(canBeTried([ago(wait - 1), ...before], NOW)).toBe(false);
  });

  it('gives up after the first attempt and 3 more', () => {
    const attempts = [2, 3, 4, 5].map((hours) => ago(hours * HOUR_MS));
    expect(attemptsLeft(attempts.slice(1), NOW)).toBe(1);
    expect(attemptsLeft(attempts, NOW)).toBe(0);
    expect(canBeTried(attempts, NOW)).toBe(false);
  });

  it('forgets an attempt after its day and the 3 next ones', () => {
    const attempts = Array.from({ length: 4 }, () => ({
      result: 'invalid' as const,
      attemptedAt: new Date('2026-03-10T08:00:00-04:00'),
    }));
    const lastDay = new Date('2026-03-13T23:59:59.999-04:00');
    expect(canBeTried(attempts, lastDay)).toBe(false);
    const next = new Date('2026-03-14T00:00:00-04:00');
    expect(canBeTried(attempts, next)).toBe(true);
    expect(attemptsLeft(attempts, next)).toBe(4);
  });

  it.each<AttemptResult>(['invalid', 'unfinished', 'read'])(
    'counts one that ended as %s',
    (result) => {
      expect(attemptsLeft([ago(HOUR_MS, result)], NOW)).toBe(3);
      expect(canBeTried([ago(SECOND_MS, result)], NOW)).toBe(false);
    },
  );

  it('never tries again one that was refused', () => {
    const attempts = [ago(300 * 24 * HOUR_MS, 'refused')];
    expect(attemptsLeft(attempts, NOW)).toBe(0);
    expect(canBeTried(attempts, NOW)).toBe(false);
  });

  it.each<AttemptResult>(['settings', 'temporary'])(
    'does not count a failure that is not of the opening: %s',
    (result) => {
      const attempts = [1, 2, 3, 4, 5].map(() => ago(SECOND_MS, result));
      expect(attemptsLeft(attempts, NOW)).toBe(4);
      expect(canBeTried(attempts, NOW)).toBe(true);
      expect(canBeTried([...attempts, ago(MINUTE_MS)], NOW)).toBe(true);
    },
  );
});

describe('outsideFailures', () => {
  it('counts the ones that are not of the opening', () => {
    const results = ['temporary', 'settings', 'temporary', 'invalid'] as const;
    expect(outsideFailures(results.map((one) => ago(0, one)))).toBe(3);
  });
});

describe('serviceWaitMs', () => {
  const failures = (count: number) =>
    Array.from({ length: count }, () => ago(0, 'temporary'));

  it('is 1 minute, 10 minutes and then always 1 hour', () => {
    const waits = [0, 1, 2, 3, 4, 30].map((n) => serviceWaitMs(failures(n)));
    expect(waits).toEqual([
      0,
      MINUTE_MS,
      10 * MINUTE_MS,
      HOUR_MS,
      HOUR_MS,
      HOUR_MS,
    ]);
  });

  it('is only for the temporary failures', () => {
    expect(serviceWaitMs([ago(0, 'settings'), ago(0, 'unfinished')])).toBe(0);
  });
});

describe('isServiceReady', () => {
  it('waits since the latest temporary failure', () => {
    const before = ago(HOUR_MS, 'temporary');
    const wait = 10 * MINUTE_MS;
    expect(isServiceReady([], NOW)).toBe(true);
    expect(isServiceReady([before, ago(wait, 'temporary')], NOW)).toBe(true);
    expect(isServiceReady([before, ago(wait - 1, 'temporary')], NOW)).toBe(
      false,
    );
    // Another kind of failure after it does not make the wait longer.
    expect(isServiceReady([before, ago(0, 'settings')], NOW)).toBe(true);
  });
});

describe('startOfDay', () => {
  it.each([
    ['2026-03-10T00:00:00.000-04:00', '2026-03-10T00:00:00-04:00'],
    ['2026-03-10T23:59:59.999-04:00', '2026-03-10T00:00:00-04:00'],
    // Already the next day in UTC.
    ['2026-03-10T21:15:30.500-04:00', '2026-03-10T00:00:00-04:00'],
    ['2026-03-11T00:00:00.000-04:00', '2026-03-11T00:00:00-04:00'],
  ])('of %s is midnight in La Paz', (now, start) => {
    expect(startOfDay(new Date(now))).toEqual(new Date(start));
  });
});
