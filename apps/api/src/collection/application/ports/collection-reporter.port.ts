import type { SourceCollection } from '../use-cases/collect-source.use-case.js';

/** Gets the news of a collection as they happen. */
export interface CollectionReporter {
  /** A source was collected and its run was saved, whatever its result. */
  collected(collection: SourceCollection): void;

  /** The run history of a source could not be read or saved. */
  historyFailed(sourceId: string, error: unknown): void;

  /** The app stopped before the source was read. It has no run. */
  stopped(sourceId: string): void;

  /** A collection was not started because another one is running. */
  skipped(): void;
}
