import { describe, expect, it } from 'vitest';
import { aJob, aPosting, aTwin } from '../../../testing/openings';
import type { Job, ListedOpening } from './opening';
import { countFitting, jobsBySource } from './jobs-by-source';

/** The 26th at 16:00 in Bolivia. */
const now = new Date('2026-12-26T20:00:00.000Z');

describe('jobsBySource', () => {
  /** How many of software, and the ids and scores of the ones that fit. */
  const countsOf = (openings: ListedOpening[], fitting: Job[]) =>
    Object.fromEntries(
      [...jobsBySource({ openings, fitting }, now)].map(([id, jobs]) => [
        id,
        [
          jobs.software,
          jobs.fitting.map(({ opening, match }) => [opening.id, match?.score]),
        ],
      ]),
    );

  it('counts the ones of each site, best score first', () => {
    const openings = [
      aPosting(1, 'a'),
      aPosting(2, 'a'),
      aPosting(3, 'a'),
      aPosting(4, 'b'),
    ];
    expect(countsOf(openings, [aJob(1, 60), aJob(2, 90)])).toEqual({
      a: [
        3,
        [
          [2, 90],
          [1, 60],
        ],
      ],
      b: [1, []],
    });
  });

  it('counts a job of two sites in each one, with its own posting', () => {
    const openings = [
      aPosting(1, 'a', { title: 'Uno' }),
      aPosting(9, 'b', { title: 'UNO' }),
    ];
    const job = aJob(
      1,
      80,
      {},
      {
        sameJob: [aTwin(9)],
      },
    );
    expect(countsOf(openings, [job])).toEqual({
      a: [1, [[1, 80]]],
      b: [1, [[9, 80]]],
    });
    const jobs = jobsBySource({ openings, fitting: [job] }, now);
    expect(jobs.get('b')?.fitting[0]?.opening.title).toBe('UNO');
  });

  it('leaves out a discarded job, and not the one he applied to', () => {
    const openings = [aPosting(1, 'a'), aPosting(2, 'a')];
    const fitting = [
      aJob(1, 90, {}, { status: 'discarded' }),
      aJob(2, 70, {}, { status: 'applied' }),
    ];
    expect(countsOf(openings, fitting)).toEqual({ a: [2, [[2, 70]]] });
  });

  it('leaves out what is not of software in his places', () => {
    expect(countsOf([aPosting(1, 'a')], [aJob(2, 90)])).toEqual({
      a: [1, []],
    });
  });

  it('leaves out what closed, before the API visits the site again', () => {
    const closesAt = '2026-12-26T19:00:00.000Z';
    const openings = [aPosting(1, 'a', { closesAt }), aPosting(2, 'a')];
    expect(countsOf(openings, [aJob(1, 90), aJob(2, 60)])).toEqual({
      a: [1, [[2, 60]]],
    });
  });

  it('counts once an opening that two pages repeat', () => {
    const openings = [aPosting(1, 'a'), aPosting(1, 'a')];
    expect(countsOf(openings, [aJob(1, 90)])).toEqual({ a: [1, [[1, 90]]] });
  });
});

describe('countFitting', () => {
  it('counts once a job that two sites have', () => {
    const openings = [aPosting(1, 'a'), aPosting(2, 'a'), aPosting(9, 'b')];
    const twice = aJob(1, 80, {}, { sameJob: [aTwin(9)] });
    const sites = jobsBySource(
      { openings, fitting: [twice, aJob(2, 60)] },
      now,
    );
    expect(countFitting([...sites.values()])).toBe(2);
    expect(countFitting([...sites.values()].toReversed())).toBe(2);
    expect(countFitting([])).toBe(0);
  });
});
