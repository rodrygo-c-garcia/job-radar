import {
  COLLECTION_SCHEDULE,
  isDue,
  lastScheduledTime,
} from '../domain/collection-schedule.js';
import { countsForSchedule, type RunStatus } from '../domain/source-run.js';
import type { CollectionReporter } from './ports/collection-reporter.port.js';
import { type JobSource, ReadStoppedError } from './ports/job-source.port.js';
import type { StoredRun } from './ports/source-run-repository.port.js';
import type {
  CollectOptions,
  CollectSourceUseCase,
} from './use-cases/collect-source.use-case.js';

/**
 * The only one that visits the sources, for the schedule and for a read by
 * hand, so there is one collection at a time in the process.
 */
export class SourceReader {
  private running: Promise<void> | null = null;
  private reading: ({ id: string } & CollectOptions) | null = null;
  private readonly stopRequest = new AbortController();
  /** When the schedule visited each source without being able to save its run. */
  private readonly unsavedVisits = new Map<string, Date[]>();
  private readonly lastUnsavedEnds = new Map<string, Date>();

  constructor(
    private readonly collectSource: CollectSourceUseCase,
    private readonly reporter: CollectionReporter,
    private readonly now: () => Date,
  ) {}

  get isRunning(): boolean {
    return this.running !== null;
  }

  get isStopping(): boolean {
    return this.stopRequest.signal.aborted;
  }

  /** The source being read now. */
  get readingId(): string | null {
    return this.reading?.id ?? null;
  }

  /** The same, only when the schedule asked for it. */
  get scheduledReadingId(): string | null {
    return this.reading?.isManual === false ? this.reading.id : null;
  }

  /**
   * Does a collection, from its checks to its last read. Only when none is
   * running, and nothing can be awaited between that check and this call.
   */
  async hold(collection: () => Promise<void>): Promise<void> {
    this.running = collection();
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }

  /** Reads a source inside `hold`. The reporter gets any problem. */
  async read(source: JobSource, { isManual }: CollectOptions): Promise<void> {
    this.reading = { id: source.id, isManual };
    let unsavedVisit: Date | null = null;
    try {
      const collection = await this.collectSource.execute(
        {
          id: source.id,
          fetchOpenings: () => {
            // Only here: CollectSourceUseCase can fail before it visits the site.
            unsavedVisit = this.now();
            return source.fetchOpenings(this.stopRequest.signal);
          },
        },
        { isManual },
      );
      unsavedVisit = null;
      this.reporter.collected(collection);
    } catch (error) {
      if (error instanceof ReadStoppedError) {
        this.reporter.stopped(source.id);
        return;
      }
      if (unsavedVisit) {
        this.lastUnsavedEnds.set(source.id, this.now());
        if (!isManual) this.addUnsavedVisit(source.id, unsavedVisit);
      }
      this.reporter.historyFailed(source.id, error);
    } finally {
      this.reading = null;
    }
  }

  /**
   * Waits for the current source and skips the rest, for good. The source is
   * told, so a long read ends early and leaves no run. Never rejects: whoever
   * asked for the collection gets its error.
   */
  async stop(): Promise<void> {
    this.stopRequest.abort();
    await this.running?.catch(() => undefined);
  }

  /**
   * Whether the schedule has to read a source, from its runs since the last
   * scheduled time. More runs do not matter. A visit whose run could not be
   * saved counts as a failed one.
   */
  isDue(sourceId: string, runs: readonly StoredRun[]): boolean {
    const since = lastScheduledTime(this.now());
    const saved = runs
      .filter((run) => run.startedAt >= since && countsForSchedule(run))
      .map(({ status }) => status);
    const unsaved = (this.unsavedVisits.get(sourceId) ?? [])
      .filter((visit) => visit >= since)
      .map((): RunStatus => 'failed');
    return isDue([...saved, ...unsaved]);
  }

  /** When the last read whose run could not be saved ended. */
  lastUnsavedEnd(sourceId: string): Date | null {
    return this.lastUnsavedEnds.get(sourceId) ?? null;
  }

  private addUnsavedVisit(sourceId: string, visit: Date): void {
    const visits = [...(this.unsavedVisits.get(sourceId) ?? []), visit];
    // Older ones cannot change whether the source is due.
    this.unsavedVisits.set(
      sourceId,
      visits.slice(-COLLECTION_SCHEDULE.maxAttempts),
    );
  }
}
