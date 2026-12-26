import type {
  SourceRunRepository,
  StoredRun,
} from '../../src/collection/application/ports/source-run-repository.port.js';
import type {
  RunStatus,
  SourceRun,
} from '../../src/collection/domain/source-run.js';

/** Stands for the run history in the unit tests of `collection`. */
export class InMemorySourceRuns implements SourceRunRepository {
  readonly saved: SourceRun[] = [];

  findRunsSinceLastOk(sourceId: string): Promise<StoredRun[]> {
    const runs = this.ofSource(sourceId);
    const lastOk = runs.findLastIndex(({ status }) => status === 'ok');
    return Promise.resolve(runs.slice(Math.max(lastOk, 0)));
  }

  async findAllSinceLastOk(): Promise<Map<string, StoredRun[]>> {
    const ids = new Set(this.saved.map(({ sourceId }) => sourceId));
    const all = new Map<string, StoredRun[]>();
    for (const id of ids) all.set(id, await this.findRunsSinceLastOk(id));
    return all;
  }

  async findStatusesSince(sourceId: string, since: Date): Promise<RunStatus[]> {
    const runs = await this.findRunsSince(sourceId, since);
    return runs.map(({ status }) => status);
  }

  findRunsSince(sourceId: string, since: Date): Promise<StoredRun[]> {
    return Promise.resolve(
      this.ofSource(sourceId).filter(({ startedAt }) => startedAt >= since),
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

  private ofSource(sourceId: string) {
    return this.saved
      .map((run, index) => ({ ...run, id: index + 1 }))
      .filter((run) => run.sourceId === sourceId);
  }
}
