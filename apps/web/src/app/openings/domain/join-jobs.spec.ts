import { describe, expect, it } from 'vitest';
import { aJob } from '../../../testing/openings';
import { joinJobs } from './join-jobs';
import type { Job } from './opening';

const twinOf = (...ids: number[]) => ({
  sameJob: ids.map((openingId) => ({
    openingId,
    url: `https://otro.example/${openingId}`,
  })),
});
const idsOf = (jobs: Job[]) => jobs.map(({ opening }) => opening.id);

describe('joinJobs', () => {
  it('adds the ones without analysis to the analyzed ones', () => {
    const jobs = joinJobs([aJob(1, 90)], [aJob(1, null), aJob(2, null)]);
    expect(idsOf(jobs)).toEqual([1, 2]);
    expect(jobs[0]?.match?.score).toBe(90);
  });

  it('leaves out a posting whose twin was analyzed', () => {
    const analyzed = [aJob(1, 90, {}, twinOf(2))];
    expect(idsOf(joinJobs(analyzed, [aJob(2, null, {}, twinOf(1))]))).toEqual([
      1,
    ]);
    // Read a moment before the other one arrived.
    expect(
      idsOf(joinJobs([aJob(1, 90)], [aJob(2, null, {}, twinOf(1))])),
    ).toEqual([1]);
  });

  it('shows one row for a job without analysis in several sites', () => {
    const candidates = [
      aJob(4, null, {}, twinOf(5, 6)),
      aJob(5, null, {}, twinOf(4, 6)),
      aJob(6, null, {}, twinOf(4, 5)),
      aJob(7, null),
    ];
    expect(idsOf(joinJobs([], candidates))).toEqual([4, 7]);
  });

  it('shows once a job that two pages of the API repeat', () => {
    expect(idsOf(joinJobs([aJob(1, 90), aJob(1, 90)], []))).toEqual([1]);
  });
});
