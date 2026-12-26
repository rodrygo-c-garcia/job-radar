import { describe, expect, it } from 'vitest';
import {
  type AttemptResult,
  attemptsLeft,
  canBeTried,
  startOfDay,
} from './attempt-rules.js';

const NOW = new Date('2026-03-10T12:00:00Z');
const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

const ago = (ms: number, result: AttemptResult = 'temporary') => ({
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
    const attempts = [1, 2, 3, 4].map((days) => ago(days * 24 * HOUR_MS));
    expect(attemptsLeft(attempts.slice(1))).toBe(1);
    expect(attemptsLeft(attempts)).toBe(0);
    expect(canBeTried(attempts, NOW)).toBe(false);
  });

  it.each<AttemptResult>(['temporary', 'invalid', 'unfinished', 'read'])(
    'counts one that ended as %s',
    (result) => {
      expect(attemptsLeft([ago(HOUR_MS, result)])).toBe(3);
      expect(canBeTried([ago(SECOND_MS, result)], NOW)).toBe(false);
    },
  );

  it('never tries again one that was refused', () => {
    const attempts = [ago(24 * HOUR_MS, 'refused')];
    expect(attemptsLeft(attempts)).toBe(0);
    expect(canBeTried(attempts, NOW)).toBe(false);
  });

  it('does not count a failure of the settings', () => {
    const attempts = [1, 2, 3, 4, 5].map(() => ago(SECOND_MS, 'settings'));
    expect(attemptsLeft(attempts)).toBe(4);
    expect(canBeTried(attempts, NOW)).toBe(true);
    expect(canBeTried([...attempts, ago(MINUTE_MS)], NOW)).toBe(true);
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
