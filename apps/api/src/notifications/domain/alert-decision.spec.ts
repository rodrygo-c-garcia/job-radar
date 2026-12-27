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
});
const unread = (since: number | null, seen = 0): AnalyzedOpening => ({
  firstSeenAt: after(seen),
  match: null,
  unreadSince: since === null ? null : after(since),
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
