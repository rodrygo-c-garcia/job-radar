import type { RunStatus, SourceRun } from '../domain/source-run.js';

export interface SourceRunRepository {
  /**
   * Status of the last `ok` run of the source and of every run after it,
   * oldest first. Of all its runs when none was `ok`.
   */
  findStatusesSinceLastOk(sourceId: string): Promise<RunStatus[]>;

  save(run: SourceRun): Promise<void>;
}
