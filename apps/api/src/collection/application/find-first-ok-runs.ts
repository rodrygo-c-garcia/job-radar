import type { SourceRunRepository } from './source-run-repository.js';

/**
 * When the first `ok` run of each source started, by source id. The openings
 * registered by a run were first seen at the time it started.
 */
export class FindFirstOkRuns {
  constructor(private readonly runs: SourceRunRepository) {}

  execute(): Promise<Map<string, Date>> {
    return this.runs.findFirstOkStarts();
  }
}
