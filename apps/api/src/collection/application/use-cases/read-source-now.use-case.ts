import type { JobSource } from '../ports/job-source.port.js';
import type { SourceRunRepository } from '../ports/source-run-repository.port.js';
import type { SourceSettingRepository } from '../ports/source-setting-repository.port.js';
import type { SourceReader } from '../source-reader.js';

/** Between a read of a source and the next one by hand, to respect its site. */
const MIN_PAUSE_MS = 15 * 60 * 1000;

type Refusal =
  /** Another collection runs, or the app is stopping. */
  | { status: 'running' }
  | { status: 'disabled' }
  | { status: 'too-soon'; retryAfterMs: number };

export type ReadRequestResult =
  | { status: 'started' }
  | { status: 'unknown' }
  /** The setting that turns off the whole collection. */
  | { status: 'collection-off' }
  | Refusal;

/** Reads one source because the candidate asks for it. */
export class ReadSourceNowUseCase {
  constructor(
    private readonly sources: readonly JobSource[],
    private readonly reader: SourceReader,
    private readonly runs: SourceRunRepository,
    private readonly settings: SourceSettingRepository,
    private readonly isCollectionOn: boolean,
    private readonly now: () => Date,
  ) {}

  /** Ends when the read starts, which goes on in the background. */
  async execute(sourceId: string): Promise<ReadRequestResult> {
    const source = this.sources.find(({ id }) => id === sourceId);
    if (!source) return { status: 'unknown' };
    if (!this.isCollectionOn) return { status: 'collection-off' };
    if (this.reader.isRunning || this.reader.isStopping) {
      return { status: 'running' };
    }

    // The checks are part of the collection. Otherwise two requests at once
    // could pass them, and both would read.
    const refusal = this.findRefusal(sourceId);
    void this.reader
      .hold(async () => {
        if ((await refusal) === null) {
          await this.reader.read(source, { isManual: true });
        }
      })
      // The request gets the error of the checks, and the reporter the rest.
      .catch(() => undefined);
    return (await refusal) ?? { status: 'started' };
  }

  private async findRefusal(sourceId: string): Promise<Refusal | null> {
    const setting = (await this.settings.findAll()).get(sourceId);
    if (setting?.enabled === false) return { status: 'disabled' };

    const lastRun = (await this.runs.findRunsSinceLastOk(sourceId)).at(-1);
    const lastEnd = Math.max(
      lastRun?.finishedAt.getTime() ?? 0,
      this.reader.lastUnsavedEnd(sourceId)?.getTime() ?? 0,
    );
    const retryAfterMs = lastEnd + MIN_PAUSE_MS - this.now().getTime();
    if (retryAfterMs > 0) return { status: 'too-soon', retryAfterMs };
    return this.reader.isStopping ? { status: 'running' } : null;
  }
}
