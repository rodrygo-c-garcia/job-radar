import {
  latestChange,
  markOf,
  type OpeningMark,
} from '../../domain/opening-mark.js';
import type { MarkRepository } from '../ports/mark-repository.port.js';

/**
 * The mark of every posting of some jobs. The postings of a job always have the
 * same one, the most recent, also before all of them have it stored.
 */
export class FindMarksUseCase {
  constructor(private readonly marks: Pick<MarkRepository, 'find'>) {}

  /** Gets the opening ids of each job, and answers by opening id. */
  async execute(
    jobs: readonly (readonly number[])[],
  ): Promise<Map<number, OpeningMark>> {
    const stored = await this.marks.find(jobs.flat());
    const byId = new Map(stored.map((one) => [one.openingId, one]));
    return new Map(
      jobs.flatMap((ids) => {
        const mark = markOf(
          latestChange(ids.flatMap((id) => byId.get(id) ?? [])),
        );
        return ids.map((id) => [id, mark] as const);
      }),
    );
  }
}
