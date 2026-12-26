import { findOpeningChanges } from '../../domain/opening-changes.js';
import type { Opening, PublishedOpening } from '../../domain/opening.js';
import type { OpeningRepository } from '../ports/opening-repository.port.js';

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
  constructor(private readonly repository: OpeningRepository) {}

  async execute(input: RegisterOpeningsInput): Promise<RegisteredOpenings> {
    const { sourceId, openings, now } = input;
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
