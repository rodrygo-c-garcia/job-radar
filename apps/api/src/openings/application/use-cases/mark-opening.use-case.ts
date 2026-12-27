import {
  type MarkChange,
  markOf,
  type OpeningMark,
} from '../../domain/opening-mark.js';
import type { MarkRepository } from '../ports/mark-repository.port.js';
import type { FindSameJobUseCase } from './find-same-job.use-case.js';
import type { GetOpeningUseCase } from './get-opening.use-case.js';

/**
 * Marks an opening and the other postings of its job, so each one keeps the
 * mark when the rest close. Null when no opening has that id.
 */
export class MarkOpeningUseCase {
  constructor(
    private readonly getOpening: Pick<GetOpeningUseCase, 'execute'>,
    private readonly findSameJob: Pick<FindSameJobUseCase, 'execute'>,
    private readonly marks: Pick<MarkRepository, 'save'>,
    private readonly now: () => Date,
  ) {}

  async execute(
    openingId: number,
    { status, reason }: Pick<MarkChange, 'status' | 'reason'>,
  ): Promise<OpeningMark | null> {
    const opening = await this.getOpening.execute(openingId);
    if (!opening) return null;
    const sameJob = await this.findSameJob.execute(opening);
    const change = { status, reason, changedAt: this.now() };
    // An undo is stored too: a twin that is closed now can have an older mark.
    await this.marks.save(
      [opening.id, ...sameJob.map((twin) => twin.openingId)].map((id) => ({
        openingId: id,
        ...change,
      })),
    );
    return markOf(change);
  }
}
