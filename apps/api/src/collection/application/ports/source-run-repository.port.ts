import type { PastRun } from '../../domain/source-incident.js';
import type { RunStatus, SourceRun } from '../../domain/source-run.js';

export type StoredRun = PastRun & Pick<SourceRun, 'found'>;

export const SOURCE_RUN_REPOSITORY = Symbol('SOURCE_RUN_REPOSITORY');

export interface SourceRunRepository {
  /**
   * The last `ok` run of the source and every run after it, oldest first. All
   * its runs when none was `ok`.
   */
  findRunsSinceLastOk(sourceId: string): Promise<StoredRun[]>;

  /** Status of the runs of the source that started at `since` or later. */
  findStatusesSince(sourceId: string, since: Date): Promise<RunStatus[]>;

  /**
   * When the first `ok` run of each source started, by source id. Sources
   * without one are left out.
   */
  findFirstOkStarts(): Promise<Map<string, Date>>;

  save(run: SourceRun): Promise<void>;
}
