import type { ListedOpening } from './ports/opening-reader.port.js';

/** The rule that finds one job in several sources, for the other modules. */
export { type ComparableOpening, groupSameJobs } from '../domain/same-job.js';

/** The postings of one job, the newest first. */
export type OpeningJob = [ListedOpening, ...ListedOpening[]];

/** Another posting of the same job. */
export interface SameJobLink {
  openingId: number;
  sourceId: string;
  /** The original posting. */
  url: string;
  /** Null when its source does not say it. */
  postedAt: Date | null;
}

/** The other postings of the job of an opening. Empty without any. */
export function findSameJob(
  jobs: readonly OpeningJob[],
  openingId: number,
): SameJobLink[] {
  const job = jobs.find((one) => one.some(({ id }) => id === openingId)) ?? [];
  return job
    .filter(({ id }) => id !== openingId)
    .map(({ id, sourceId, url, postedAt }) => ({
      openingId: id,
      sourceId,
      url,
      postedAt,
    }));
}
