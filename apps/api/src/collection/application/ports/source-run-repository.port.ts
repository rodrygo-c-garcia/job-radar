import type { PastRun } from '../../domain/source-incident.js';
import type { RunStatus, SourceRun } from '../../domain/source-run.js';

export type StoredRun = PastRun &
  Pick<SourceRun, 'finishedAt' | 'found' | 'added' | 'closed'>;

export const SOURCE_RUN_REPOSITORY = Symbol('SOURCE_RUN_REPOSITORY');

export interface SourceRunRepository {
  /**
   * The last `ok` run of the source and every run after it, oldest first. All
   * its runs when none was `ok`.
   */
  findRunsSinceLastOk(sourceId: string): Promise<StoredRun[]>;

  /** The same for every source, by its id. One without runs is left out. */
  findAllSinceLastOk(): Promise<Map<string, StoredRun[]>>;

  /** Status of the runs of the source that started at `since` or later. */
  findStatusesSince(sourceId: string, since: Date): Promise<RunStatus[]>;

  /** The runs of the source that started at `since` or later. */
  findRunsSince(sourceId: string, since: Date): Promise<StoredRun[]>;

  /**
   * When the first `ok` run of each source started, by source id. Sources
   * without one are left out.
   */
  findFirstOkStarts(): Promise<Map<string, Date>>;

  save(run: SourceRun): Promise<void>;
}
