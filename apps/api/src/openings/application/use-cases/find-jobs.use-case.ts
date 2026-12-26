import type {
  OpeningFilters,
  OpeningReader,
} from '../ports/opening-reader.port.js';
import { groupSameJobs, type OpeningJob } from '../same-job.js';

/**
 * The stored openings, grouped by job. It always compares every opening with
 * that status, so a job is the same whatever the page and the other filters.
 *
 * An open opening and a closed one are never joined, as in the alerts: one that
 * is published after the other closed is a new job.
 */
export class FindJobsUseCase {
  constructor(private readonly reader: Pick<OpeningReader, 'find'>) {}

  async execute(status: OpeningFilters['status']): Promise<OpeningJob[]> {
    // The newest first, and so are the openings of each job.
    const { items } = await this.reader.find({ status });
    return [
      ...groupSameJobs(items.filter(({ closedAt }) => closedAt === null)),
      ...groupSameJobs(items.filter(({ closedAt }) => closedAt !== null)),
    ];
  }
}
