import type { RunStatus, SourceRun } from '../domain/source-run.js';

export interface SourceRunRepository {
  /**
   * Status of the last `ok` run of the source and of every run after it,
   * oldest first. Of all its runs when none was `ok`.
   */
  findStatusesSinceLastOk(sourceId: string): Promise<RunStatus[]>;

  /** Status of the runs of the source that started at `since` or later. */
  findStatusesSince(sourceId: string, since: Date): Promise<RunStatus[]>;

  save(run: SourceRun): Promise<void>;
}
