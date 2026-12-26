import type { RunStatus, SourceRun } from '../domain/source-run.js';

export interface SourceRunRepository {
  /**
   * Status of the last `ok` run of the source and of every run after it,
   * oldest first. Of all its runs when none was `ok`.
   */
  findStatusesSinceLastOk(sourceId: string): Promise<RunStatus[]>;

  /** Status of the runs of the source that started at `since` or later. */
  findStatusesSince(sourceId: string, since: Date): Promise<RunStatus[]>;

  /**
   * When the first `ok` run of each source started, by source id. Sources
   * without one are left out.
   */
  findFirstOkStarts(): Promise<Map<string, Date>>;

  save(run: SourceRun): Promise<void>;
}
