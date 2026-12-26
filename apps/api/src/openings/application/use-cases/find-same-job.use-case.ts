import type { ListedOpening } from '../ports/opening-reader.port.js';
import { findSameJob, type SameJobLink } from '../same-job.js';
import type { FindJobsUseCase } from './find-jobs.use-case.js';

/** The other postings of the job of one opening. */
export class FindSameJobUseCase {
  constructor(private readonly findJobs: Pick<FindJobsUseCase, 'execute'>) {}

  async execute({
    id,
    closedAt,
  }: Pick<ListedOpening, 'id' | 'closedAt'>): Promise<SameJobLink[]> {
    const jobs = await this.findJobs.execute(
      closedAt === null ? 'open' : 'closed',
    );
    return findSameJob(jobs, id);
  }
}
