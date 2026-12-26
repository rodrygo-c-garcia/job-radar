import { describe, expect, it } from 'vitest';
import { aJob, aMatch } from '../../../testing/openings';
import {
  fitText,
  pickClosingSoon,
  pickClosingToday,
  pickFeatured,
  seeAllText,
} from './highlights';
import type { Job } from './opening';

/** The 26th at 15:00 in Bolivia. */
const now = new Date('2026-12-26T19:00:00.000Z');

/** The end of a day that is some days from now, in Bolivia. */
function closesIn(days: number) {
  const closesAt = new Date(Date.UTC(2026, 11, 27 + days, 3, 59, 59));
  return { closesAt: closesAt.toISOString() };
}
const idOf = (job: Job | null) => job?.opening.id ?? null;
const featuredOf = (...jobs: Job[]) => idOf(pickFeatured(jobs, now));

describe('pickFeatured', () => {
  it('is the best score when none closes soon', () => {
    expect(featuredOf(aJob(1, 80), aJob(2, 95, closesIn(4)), aJob(3, 60))).toBe(
      2,
    );
  });

  it('is first the one that closes within 3 days', () => {
    expect(featuredOf(aJob(1, 95), aJob(2, 55, closesIn(3)))).toBe(2);
    expect(featuredOf(aJob(1, 95), aJob(2, 55, closesIn(4)))).toBe(1);
  });

  it('is the best score of the ones that close within 3 days', () => {
    expect(featuredOf(aJob(1, 60, closesIn(0)), aJob(2, 90, closesIn(3)))).toBe(
      2,
    );
  });

  it('uses the score before the brakes to break a tie', () => {
    const braked = (id: number, scoreBeforeBrakes: number) =>
      aJob(id, 60, {}, { match: aMatch({ score: 60, scoreBeforeBrakes }) });
    expect(featuredOf(braked(1, 70), braked(2, 85))).toBe(2);
  });

  it('is never low, without analysis, decided nor closed', () => {
    expect(
      featuredOf(
        aJob(1, 49, closesIn(1)),
        aJob(2, null, closesIn(1)),
        aJob(3, 90, {}, { status: 'applied' }),
        aJob(4, 90, {}, { status: 'discarded' }),
        aJob(5, 90, { status: 'closed' }),
      ),
    ).toBeNull();
    expect(featuredOf(aJob(1, 50, {}, { status: 'interested' }))).toBe(1);
  });
});

describe('pickClosingSoon', () => {
  const soonOf = (jobs: Job[], featured: Job | null = null) =>
    pickClosingSoon(jobs, featured, now).map(({ opening }) => opening.id);

  it('has the ones that close within 14 days, the soonest first', () => {
    expect(
      soonOf([
        aJob(1, 90),
        aJob(2, 45, closesIn(14)),
        aJob(3, 90, closesIn(15)),
        aJob(4, null, closesIn(0)),
        aJob(5, 60, closesIn(5)),
      ]),
    ).toEqual([4, 5, 2]);
  });

  it('has 4 at most, without the featured one', () => {
    const jobs = [1, 2, 3, 4, 5, 6].map((id) => aJob(id, 80, closesIn(id)));
    expect(soonOf(jobs, jobs[1])).toEqual([1, 3, 4, 5]);
  });

  it('has only the ones to decide', () => {
    expect(
      soonOf([
        aJob(1, 90, closesIn(1), { status: 'applied' }),
        aJob(2, 90, closesIn(1), { status: 'discarded' }),
        aJob(3, 90, { ...closesIn(1), status: 'closed' }),
        aJob(4, 90, closesIn(1), { status: 'interested' }),
      ]),
    ).toEqual([4]);
  });
});

describe('fitText', () => {
  it.each([
    [[90, 75, 60], '2 van con vos'],
    [[90, 45], 'Una va con vos'],
    [[74, 50], '2 para intentar'],
    [[60, 30, null], 'Una para intentar'],
    [[45, null], 'Estás al día'],
    [[], 'Estás al día'],
  ])('%j says "%s"', (scores, text) => {
    expect(
      fitText(
        scores.map((score, id) => aJob(id, score)),
        now,
      ),
    ).toBe(text);
  });

  it('counts only the ones to decide', () => {
    const jobs = [
      aJob(1, 90, {}, { status: 'applied' }),
      aJob(2, 90, { status: 'closed' }),
    ];
    expect(fitText(jobs, now)).toBe('Estás al día');
  });
});

describe('seeAllText', () => {
  it.each([
    [[90, 75, 60], 'Ver las 2 que van con vos'],
    [[90, 45], 'Ver la que va con vos'],
    [[74, null], 'Ver tus vacantes'],
    [[], 'Ver tus vacantes'],
  ])('%j says "%s"', (scores, text) => {
    const jobs = scores.map((score, id) => aJob(id, score));
    expect(seeAllText(jobs, now)).toBe(text);
  });
});

describe('pickClosingToday', () => {
  it('has the ones to decide that close today, the best first', () => {
    const jobs = [
      aJob(1, null, closesIn(0)),
      aJob(2, 60, closesIn(0)),
      aJob(3, 90, closesIn(0), { status: 'applied' }),
      aJob(4, 90, closesIn(1)),
      aJob(5, 90, { ...closesIn(0), status: 'closed' }),
      aJob(6, 90),
    ];
    expect(
      pickClosingToday(jobs, now).map(({ opening }) => opening.id),
    ).toEqual([2, 1]);
  });
});
