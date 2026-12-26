import {
  COLLECTION_SCHEDULE,
  isDue,
  lastScheduledTime,
} from '../../domain/collection-schedule.js';
import type { RunStatus } from '../../domain/source-run.js';
import type { CollectionReporter } from '../ports/collection-reporter.port.js';
import { type JobSource, ReadStoppedError } from '../ports/job-source.port.js';
import type { SourceRunRepository } from '../ports/source-run-repository.port.js';
import type { CollectSourceUseCase } from './collect-source.use-case.js';

/** Collects the due sources, one after another and one collection at a time. */
export class CollectSourcesUseCase {
  /** When each source was visited without being able to save its run. */
  private readonly unsavedVisits = new Map<string, Date[]>();
  private running: Promise<void> | null = null;
  private readonly stopRequest = new AbortController();

  constructor(
    private readonly sources: readonly JobSource[],
    private readonly collectSource: CollectSourceUseCase,
    private readonly runs: SourceRunRepository,
    private readonly reporter: CollectionReporter,
    private readonly now: () => Date,
  ) {}

  get isRunning(): boolean {
    return this.running !== null;
  }

  /**
   * Leaves out the sources that are not due, so it can be called often. Ends
   * when the last source ends. A source that fails does not stop the rest.
   * Does nothing while another collection runs, or after `stop`.
   */
  async execute(): Promise<void> {
    if (this.stopping) return;
    if (this.running) {
      this.reporter.skipped();
      return;
    }
    this.running = this.collectDue();
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }

  /**
   * Waits for the current source and skips the rest, for good. The source is
   * told, so a long read ends early and leaves no run.
   */
  async stop(): Promise<void> {
    this.stopRequest.abort();
    await this.running;
  }

  private get stopping(): boolean {
    return this.stopRequest.signal.aborted;
  }

  private async collectDue(): Promise<void> {
    for (const source of this.sources) {
      if (this.stopping) return;
      await this.collect(source);
    }
  }

  private async collect(source: JobSource): Promise<void> {
    let unsavedVisit: Date | null = null;
    try {
      if (!(await this.isDue(source))) return;
      // It may have been asked to stop during the check above.
      if (this.stopping) return;
      const collection = await this.collectSource.execute({
        id: source.id,
        fetchOpenings: () => {
          // Only here: CollectSourceUseCase can fail before it visits the site.
          unsavedVisit = this.now();
          return source.fetchOpenings(this.stopRequest.signal);
        },
      });
      unsavedVisit = null;
      this.reporter.collected(collection);
    } catch (error) {
      if (error instanceof ReadStoppedError) {
        this.reporter.stopped(source.id);
        return;
      }
      if (unsavedVisit) this.addUnsavedVisit(source.id, unsavedVisit);
      this.reporter.historyFailed(source.id, error);
    }
  }

  private addUnsavedVisit(sourceId: string, visit: Date): void {
    const visits = [...(this.unsavedVisits.get(sourceId) ?? []), visit];
    // Older ones cannot change whether the source is due.
    this.unsavedVisits.set(
      sourceId,
      visits.slice(-COLLECTION_SCHEDULE.maxAttempts),
    );
  }

  /** A visit whose run could not be saved counts as a failed one. */
  private async isDue(source: JobSource): Promise<boolean> {
    const since = lastScheduledTime(this.now());
    const saved = await this.runs.findStatusesSince(source.id, since);
    const unsaved = (this.unsavedVisits.get(source.id) ?? [])
      .filter((visit) => visit >= since)
      .map((): RunStatus => 'failed');
    return isDue([...saved, ...unsaved]);
  }
}
