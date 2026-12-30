import { describe, expect, it } from 'vitest';
import { type AnalyzedOpening, decideAlert } from './alert-decision.js';
import type { JobMatch } from './job-match.js';

const MINUTE_MS = 60_000;
const SEEN = new Date('2026-03-10T11:00:00-04:00');
const after = (minutes: number) =>
  new Date(SEEN.getTime() + minutes * MINUTE_MS);

const matchOf = (score: number, level: JobMatch['level']): JobMatch => ({
  score,
  level,
  brakes: [],
  requirements: [],
  jobLevel: 'unknown',
  yearsRequired: null,
  yearsOfExperience: 3,
  reason: '',
  warnings: [],
  workplace: null,
});
const LOW = matchOf(45, 'low');
const TRY = matchOf(60, 'try');
const APPLY = matchOf(95, 'apply');

const read = (match: JobMatch): AnalyzedOpening => ({
  firstSeenAt: SEEN,
  match,
  unreadSince: null,
  hasRequestsLeft: false,
});
const unread = (since: number | null, seen = 0): AnalyzedOpening => ({
  firstSeenAt: after(seen),
  match: null,
  unreadSince: since === null ? null : after(since),
  hasRequestsLeft: since !== null,
});

const WAIT = { kind: 'wait' };
const WITHOUT_SCORE = { kind: 'alert', match: null };

describe('decideAlert', () => {
  it.each([APPLY, TRY])('alerts at once with the level $level', (match) => {
    expect(decideAlert([read(match)], SEEN)).toEqual({ kind: 'alert', match });
  });

  it('says nothing about a low one, however long it has been there', () => {
    expect(decideAlert([read(LOW)], after(10_000))).toEqual({ kind: 'silent' });
  });

  it.each([
    [0, WAIT],
    [29, WAIT],
    [30, WITHOUT_SCORE],
  ])(
    'waits up to 30 minutes since it was first seen: %i',
    (minutes, decision) => {
      expect(decideAlert([unread(1)], after(minutes))).toEqual(decision);
    },
  );

  it('does not wait when nothing is going to read it', () => {
    expect(decideAlert([unread(null)], SEEN)).toEqual(WITHOUT_SCORE);
  });

  it.each([
    [1000, WAIT],
    [1029, WAIT],
    [1030, WITHOUT_SCORE],
  ])(
    'gives its 30 minutes to an old one from when it could be read: %i',
    (minutes, decision) => {
      expect(decideAlert([unread(1000)], after(minutes))).toEqual(decision);
    },
  );

  describe('of the first read of a source', () => {
    const decide = (minutes: number, ...job: AnalyzedOpening[]) =>
      decideAlert(job, after(minutes), { isFirstRead: true });
    const TWO_DAYS = 48 * 60;
    const exhausted = { ...unread(1), hasRequestsLeft: false };

    it.each([
      [30, WAIT],
      [TWO_DAYS - 1, WAIT],
      [TWO_DAYS, WITHOUT_SCORE],
    ])('waits up to 48 hours: %i minutes', (minutes, decision) => {
      expect(decide(minutes, unread(1))).toEqual(decision);
    });

    it('has the same 48 hours after a restart', () => {
      const restarted = unread(TWO_DAYS - 10);
      expect(decide(TWO_DAYS - 1, restarted)).toEqual(WAIT);
      // An old one still has its 30 minutes.
      expect(decide(TWO_DAYS + 19, restarted)).toEqual(WAIT);
      expect(decide(TWO_DAYS + 20, restarted)).toEqual(WITHOUT_SCORE);
    });

    it('waits only 30 minutes without requests left', () => {
      expect(decide(29, exhausted)).toEqual(WAIT);
      expect(decide(30, exhausted)).toEqual(WITHOUT_SCORE);
    });

    it('does not wait when the analysis is off', () => {
      expect(decide(0, unread(null))).toEqual(WITHOUT_SCORE);
    });

    it('waits while any of its twins can be read, since the first one', () => {
      expect(decide(60, exhausted, unread(1))).toEqual(WAIT);
      expect(decide(TWO_DAYS, unread(1), unread(60, 60))).toEqual(
        WITHOUT_SCORE,
      );
    });

    it('goes out as soon as it has a score', () => {
      const alert = { kind: 'alert', match: TRY };
      expect(decide(1, read(TRY))).toEqual(alert);
      expect(decide(1, read(LOW))).toEqual({ kind: 'silent' });
    });
  });

  describe('of a job in two sources', () => {
    it('uses the analysis of any of them, the best one if they differ', () => {
      const alert = { kind: 'alert', match: APPLY };
      expect(decideAlert([unread(0), read(APPLY)], SEEN)).toEqual(alert);
      expect(decideAlert([read(LOW), read(APPLY)], SEEN)).toEqual(alert);
      expect(decideAlert([read(LOW), unread(0)], after(60))).toEqual({
        kind: 'silent',
      });
    });

    it('waits since the first one was seen', () => {
      const job = [unread(20, 20), unread(0)];
      expect(decideAlert(job, after(29))).toEqual(WAIT);
      expect(decideAlert(job, after(30))).toEqual(WITHOUT_SCORE);
    });
  });
});
