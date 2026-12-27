import { findOpeningChanges } from '../../domain/opening-changes.js';
import type { Opening, PublishedOpening } from '../../domain/opening.js';
import type { OpeningRepository } from '../ports/opening-repository.port.js';
import type { SettleMarksUseCase } from './settle-marks.use-case.js';

export type { Opening, PublishedOpening } from '../../domain/opening.js';

export interface RegisterOpeningsInput {
  sourceId: string;
  /**
   * The complete list of one successful read. Openings missing from it are
   * closed, so the caller must not pass a failed or doubtful read.
   */
  openings: readonly PublishedOpening[];
  now: Date;
}

/** `added` has every new opening, whatever its topic, place or closing date. */
export interface RegisteredOpenings {
  added: Opening[];
  updated: number;
  closed: number;
  reopened: number;
}

export class RegisterOpeningsUseCase {
  constructor(
    private readonly repository: OpeningRepository,
    /** Null only where nobody marks the openings, as in most unit tests. */
    private readonly settleMarks: Pick<
      SettleMarksUseCase,
      'execute'
    > | null = null,
  ) {}

  async execute(input: RegisterOpeningsInput): Promise<RegisteredOpenings> {
    const { sourceId, openings, now } = input;
    // Before the change, which can take a posting away from its job.
    await this.settleMarks?.execute();
    const changes = await this.repository.update(sourceId, (stored) =>
      findOpeningChanges({ sourceId, stored, read: openings, now }),
    );
    return {
      added: changes.added,
      updated: changes.updated.length,
      closed: changes.closed.length,
      reopened: changes.reopened.length,
    };
  }
}
