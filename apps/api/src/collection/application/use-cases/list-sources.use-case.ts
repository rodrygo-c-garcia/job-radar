import { nextScheduledTime } from '../../domain/collection-schedule.js';
import { findIncident } from '../../domain/source-incident.js';
import type { JobSource } from '../ports/job-source.port.js';
import type {
  SourceRunRepository,
  StoredRun,
} from '../ports/source-run-repository.port.js';
import type {
  SourceSetting,
  SourceSettingRepository,
} from '../ports/source-setting-repository.port.js';
import type { SourceReader } from '../source-reader.js';

export interface SourceStatus {
  id: string;
  /** For people. */
  name: string;
  /** The page of its jobs, when it is not `https://<name>`. */
  url?: string;
  /** ISO code, or null for a site of several countries. */
  country: string | null;
  enabled: boolean;
  /** Whatever its result, and also by hand. Null when it was never read. */
  lastRun: StoredRun | null;
  /**
   * Since when it is down, as in the warnings. Null when it is not, or while
   * it is off, because nobody watches it.
   */
  failingSince: Date | null;
  isRunning: boolean;
  /** Now when it is due. Null when nobody will read it. */
  nextRunAt: Date | null;
}

type ListedSource = Pick<JobSource, 'id' | 'name' | 'url' | 'country'>;

/** Every source that the app knows, in the order it reads them. */
export class ListSourcesUseCase {
  constructor(
    private readonly sources: readonly ListedSource[],
    private readonly reader: SourceReader,
    private readonly runs: SourceRunRepository,
    private readonly settings: SourceSettingRepository,
    private readonly isCollectionOn: boolean,
    private readonly now: () => Date,
  ) {}

  async execute(): Promise<SourceStatus[]> {
    const settings = await this.settings.findAll();
    const runs = await this.runs.findAllSinceLastOk();
    return this.sources.map((source) =>
      this.toStatus(source, settings.get(source.id), runs.get(source.id) ?? []),
    );
  }

  private toStatus(
    { id, name, url, country }: ListedSource,
    setting: SourceSetting | undefined,
    runs: readonly StoredRun[],
  ): SourceStatus {
    const enabled = setting?.enabled ?? true;
    const incident = enabled ? findIncident(runs, setting?.changedAt) : null;
    return {
      id,
      name,
      url,
      country,
      enabled,
      lastRun: runs.at(-1) ?? null,
      failingSince: incident?.startedAt ?? null,
      isRunning: this.reader.readingId === id,
      nextRunAt:
        enabled && this.isCollectionOn ? this.findNextRun(id, runs) : null,
    };
  }

  private findNextRun(id: string, runs: readonly StoredRun[]): Date {
    const now = this.now();
    // A scheduled read is the one that was due. One by hand may not count.
    const isWaiting =
      this.reader.scheduledReadingId !== id && this.reader.isDue(id, runs);
    return isWaiting ? now : nextScheduledTime(now);
  }
}
