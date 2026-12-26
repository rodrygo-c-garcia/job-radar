import { lastScheduledTime } from '../../domain/collection-schedule.js';
import type { CollectionReporter } from '../ports/collection-reporter.port.js';
import type { JobSource } from '../ports/job-source.port.js';
import type { SourceRunRepository } from '../ports/source-run-repository.port.js';
import type { SourceSettingRepository } from '../ports/source-setting-repository.port.js';
import type { SourceReader } from '../source-reader.js';

/** Collects the due sources, one after another and one collection at a time. */
export class CollectSourcesUseCase {
  constructor(
    private readonly sources: readonly JobSource[],
    private readonly reader: SourceReader,
    private readonly runs: SourceRunRepository,
    private readonly settings: SourceSettingRepository,
    private readonly reporter: CollectionReporter,
    private readonly now: () => Date,
  ) {}

  /** Also while a source is read by hand. */
  get isRunning(): boolean {
    return this.reader.isRunning;
  }

  /**
   * Leaves out the sources that are off or not due, so it can be called often.
   * Ends when the last source ends. A source that fails does not stop the rest.
   * Does nothing while another collection runs, or after `stop`.
   */
  async execute(): Promise<void> {
    if (this.reader.isStopping) return;
    if (this.reader.isRunning) {
      this.reporter.skipped();
      return;
    }
    await this.reader.hold(() => this.collectDue());
  }

  /** Waits for the current source and skips the rest, for good. */
  async stop(): Promise<void> {
    await this.reader.stop();
  }

  private async collectDue(): Promise<void> {
    for (const source of this.sources) {
      const isWanted = !this.reader.isStopping && (await this.isWanted(source));
      // It may have been asked to stop during the check above.
      if (this.reader.isStopping) return;
      if (isWanted) await this.reader.read(source, { isManual: false });
    }
  }

  /** Just before its turn, because the ones before it can take minutes. */
  private async isWanted(source: JobSource): Promise<boolean> {
    try {
      const setting = (await this.settings.findAll()).get(source.id);
      if (setting?.enabled === false) return false;
      const since = lastScheduledTime(this.now());
      return this.reader.isDue(
        source.id,
        await this.runs.findRunsSince(source.id, since),
      );
    } catch (error) {
      this.reporter.historyFailed(source.id, error);
      return false;
    }
  }
}
