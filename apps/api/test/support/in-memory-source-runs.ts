import type { SourceRunRepository } from '../../src/collection/application/source-run-repository.js';
import type {
  RunStatus,
  SourceRun,
} from '../../src/collection/domain/source-run.js';

/** Stands for the run history in the unit tests of `collection`. */
export class InMemorySourceRuns implements SourceRunRepository {
  readonly saved: SourceRun[] = [];

  findStatusesSinceLastOk(sourceId: string): Promise<RunStatus[]> {
    const statuses = this.ofSource(sourceId).map(({ status }) => status);
    return Promise.resolve(
      statuses.slice(Math.max(statuses.lastIndexOf('ok'), 0)),
    );
  }

  findStatusesSince(sourceId: string, since: Date): Promise<RunStatus[]> {
    return Promise.resolve(
      this.ofSource(sourceId)
        .filter(({ startedAt }) => startedAt >= since)
        .map(({ status }) => status),
    );
  }

  findFirstOkStarts(): Promise<Map<string, Date>> {
    const ok = this.saved.filter(({ status }) => status === 'ok');
    // With a repeated key, a Map keeps the last value: here, the first run.
    return Promise.resolve(
      new Map(
        ok.toReversed().map(({ sourceId, startedAt }) => [sourceId, startedAt]),
      ),
    );
  }

  save(run: SourceRun): Promise<void> {
    this.saved.push(run);
    return Promise.resolve();
  }

  private ofSource(sourceId: string): SourceRun[] {
    return this.saved.filter((run) => run.sourceId === sourceId);
  }
}
