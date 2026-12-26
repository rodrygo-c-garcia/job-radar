import { latestChange } from '../../domain/opening-mark.js';
import type { MarkRepository } from '../ports/mark-repository.port.js';
import type { FindJobsUseCase } from './find-jobs.use-case.js';

/**
 * Stores the mark of each open job in all its postings. A twin that arrived
 * after the mark has none of its own, and would lose it when the marked posting
 * closes or changes its title. So this goes before every change of a source.
 *
 * The closed ones keep their own: a job published again is another one.
 */
export class SettleMarksUseCase {
  constructor(
    private readonly findJobs: Pick<FindJobsUseCase, 'execute'>,
    private readonly marks: Pick<MarkRepository, 'find' | 'saveNewer'>,
  ) {}

  async execute(): Promise<void> {
    const jobs = await this.findJobs.execute('open');
    const stored = await this.marks.find(jobs.flat().map(({ id }) => id));
    const byId = new Map(stored.map((one) => [one.openingId, one]));
    const missing = jobs.flatMap((job) => {
      const latest = latestChange(job.flatMap(({ id }) => byId.get(id) ?? []));
      if (!latest) return [];
      return job
        .filter(({ id }) => {
          const own = byId.get(id);
          return !own || own.changedAt < latest.changedAt;
        })
        .map(({ id }) => ({ ...latest, openingId: id }));
    });
    // The candidate can mark one meanwhile, and that is newer.
    if (missing.length > 0) await this.marks.saveNewer(missing);
  }
}
