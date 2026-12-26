import { latestChange } from '../../domain/opening-mark.js';
import type { MarkRepository } from '../ports/mark-repository.port.js';
import type { FindJobsUseCase } from './find-jobs.use-case.js';

/**
 * Stores the mark of each job in its postings, before every change of a source
 * can separate them:
 *
 * - A twin that arrived after the mark has none of its own. It would lose the
 *   mark when the marked posting closes or changes its title.
 * - Two that closed one after the other can have different marks. The old one
 *   would come back if its posting opens again.
 *
 * A closed posting without a mark stays without it: if it opens again, it is
 * the job that was published after the marked one closed.
 */
export class SettleMarksUseCase {
  constructor(
    private readonly findJobs: Pick<FindJobsUseCase, 'execute'>,
    private readonly marks: Pick<MarkRepository, 'find' | 'saveNewer'>,
  ) {}

  async execute(): Promise<void> {
    const jobs = await this.findJobs.execute('all');
    const stored = await this.marks.find(jobs.flat().map(({ id }) => id));
    const byId = new Map(stored.map((one) => [one.openingId, one]));
    const outdated = jobs.flatMap((job) => {
      const latest = latestChange(job.flatMap(({ id }) => byId.get(id) ?? []));
      if (!latest) return [];
      return job
        .filter(({ id, closedAt }) => {
          const own = byId.get(id);
          return own ? own.changedAt < latest.changedAt : closedAt === null;
        })
        .map(({ id }) => ({ ...latest, openingId: id }));
    });
    // The candidate can mark one meanwhile, and that is newer.
    if (outdated.length > 0) await this.marks.saveNewer(outdated);
  }
}
