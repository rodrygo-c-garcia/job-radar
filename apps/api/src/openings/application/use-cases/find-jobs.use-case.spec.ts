import { describe, expect, it } from 'vitest';
import type { ListedOpening } from '../ports/opening-reader.port.js';
import { findSameJob } from '../same-job.js';
import { FindJobsUseCase } from './find-jobs.use-case.js';

const DAY = new Date('2026-03-10T12:00:00Z');

function opening(
  id: number,
  sourceId: string,
  changes: Partial<ListedOpening> = {},
): ListedOpening {
  return {
    id,
    sourceId,
    externalId: `${id}`,
    title: 'Desarrollador Java',
    company: 'Empresa Inventada',
    location: 'Cochabamba',
    country: 'BO',
    remote: false,
    postedAt: DAY,
    closesAt: null,
    url: `https://example.com/${id}`,
    topic: 'development',
    acceptedPlace: true,
    firstSeenAt: DAY,
    closedAt: null,
    ...changes,
  };
}

/** As the reader gives them: the newest first. */
function findJobs(...openings: ListedOpening[]) {
  return new FindJobsUseCase({
    find: (filters) => {
      expect(filters).toEqual({ status: 'all' });
      return Promise.resolve({ items: openings, total: openings.length });
    },
  }).execute('all');
}

const idsOf = (jobs: readonly (readonly ListedOpening[])[]) =>
  jobs.map((job) => job.map(({ id }) => id));

describe('FindJobsUseCase', () => {
  it('puts the postings of a job together, the newest first', async () => {
    const jobs = await findJobs(
      opening(4, 'a'),
      opening(3, 'a', { title: 'Tester QA' }),
      opening(2, 'b'),
      opening(1, 'c'),
    );
    expect(idsOf(jobs)).toEqual([[4, 2, 1], [3]]);
  });

  it('keeps two equal postings of one source as two jobs', async () => {
    const jobs = await findJobs(
      opening(3, 'a'),
      opening(2, 'a'),
      opening(1, 'b'),
    );
    expect(idsOf(jobs)).toEqual([[3, 1], [2]]);
  });

  it('never joins an open posting with a closed one', async () => {
    const closed = { closedAt: DAY };
    const jobs = await findJobs(
      opening(4, 'a', closed),
      opening(3, 'b'),
      opening(2, 'c', closed),
      opening(1, 'd'),
    );
    expect(idsOf(jobs)).toEqual([
      [3, 1],
      [4, 2],
    ]);
  });
});

describe('findSameJob', () => {
  it('gives the others of the job, without the opening itself', async () => {
    const jobs = await findJobs(
      opening(3, 'a'),
      opening(2, 'b', { postedAt: null }),
      opening(1, 'a', { title: 'Tester QA' }),
    );
    expect(findSameJob(jobs, 2)).toEqual([
      {
        openingId: 3,
        sourceId: 'a',
        url: 'https://example.com/3',
        postedAt: DAY,
      },
    ]);
    expect(findSameJob(jobs, 3)).toMatchObject([
      { openingId: 2, postedAt: null },
    ]);
    expect(findSameJob(jobs, 1)).toEqual([]);
    expect(findSameJob(jobs, 99)).toEqual([]);
  });
});
