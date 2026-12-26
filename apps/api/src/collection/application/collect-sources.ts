import { isDue, lastScheduledTime } from '../domain/collection-schedule.js';
import type { CollectSource } from './collect-source.js';
import type { CollectionReporter } from './collection-reporter.js';
import type { JobSource } from './job-source.js';
import type { SourceRunRepository } from './source-run-repository.js';

/** Collects the due sources, one after another and one collection at a time. */
export class CollectSources {
  /** Last visit of the sources whose run could not be saved. */
  private readonly unsavedVisits = new Map<string, Date>();
  private running: Promise<void> | null = null;
  private stopping = false;

  constructor(
    private readonly sources: readonly JobSource[],
    private readonly collectSource: CollectSource,
    private readonly runs: SourceRunRepository,
    private readonly reporter: CollectionReporter,
    private readonly now: () => Date,
  ) {}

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

  /** Waits for the current source and skips the rest, for good. */
  async stop(): Promise<void> {
    this.stopping = true;
    await this.running;
  }

  private async collectDue(): Promise<void> {
    for (const source of this.sources) {
      if (this.stopping) return;
      await this.collect(source);
    }
  }

  private async collect(source: JobSource): Promise<void> {
    try {
      if (!(await this.isDue(source))) return;
      // It may have been asked to stop during the check above.
      if (this.stopping) return;
      const collection = await this.collectSource.execute({
        id: source.id,
        fetchOpenings: () => {
          // Only here: CollectSource can fail before it visits the site.
          this.unsavedVisits.set(source.id, this.now());
          return source.fetchOpenings();
        },
      });
      this.unsavedVisits.delete(source.id);
      this.reporter.collected(collection);
    } catch (error) {
      this.reporter.historyFailed(source.id, error);
    }
  }

  private async isDue(source: JobSource): Promise<boolean> {
    const since = lastScheduledTime(this.now());
    const unsaved = this.unsavedVisits.get(source.id);
    if (unsaved && unsaved >= since) return false;
    return isDue(await this.runs.findStatusesSince(source.id, since));
  }
}
