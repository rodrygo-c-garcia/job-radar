import type { CountOpenOpeningsUseCase } from '../../../openings/application/use-cases/count-open-openings.use-case.js';
import type {
  Opening,
  PublishedOpening,
  RegisteredOpenings,
  RegisterOpeningsUseCase,
} from '../../../openings/application/use-cases/register-openings.use-case.js';
import {
  countsForSchedule,
  countsSince,
  findIncidentChange,
  type IncidentChange,
  isFirstOkRun,
  type RunStatus,
  type SourceRun,
  statusOfRead,
} from '../../domain/source-run.js';
import {
  type CollectedOpening,
  type JobSource,
  ReadStoppedError,
} from '../ports/job-source.port.js';
import type { SourceRunRepository } from '../ports/source-run-repository.port.js';
import type { SourceSettingRepository } from '../ports/source-setting-repository.port.js';

export type { IncidentChange, SourceRun } from '../../domain/source-run.js';

export interface SourceCollection {
  /** The run, as saved. */
  run: SourceRun;
  /** Whether this is the first `ok` run of the source. */
  firstOk: boolean;
  incident: IncidentChange;
  /** Every new opening, whatever its topic, place or closing date. */
  added: Opening[];
  /** What made the run fail, as thrown. Undefined when it did not fail. */
  cause: unknown;
}

export interface CollectOptions {
  /** The candidate asked for it, instead of the schedule. */
  isManual: boolean;
}

/** Reads one source, registers its openings and saves how it went. */
export class CollectSourceUseCase {
  constructor(
    private readonly registerOpenings: RegisterOpeningsUseCase,
    private readonly countOpenOpenings: CountOpenOpeningsUseCase,
    private readonly runs: SourceRunRepository,
    private readonly settings: SourceSettingRepository,
    private readonly now: () => Date,
  ) {}

  /**
   * A problem of the source or of the registration does not reject: the run
   * tells it. Rejects only when the run history or the setting of the source
   * cannot be read, when the run cannot be saved, or when the read was stopped:
   * that is not a run.
   */
  async execute(
    source: Pick<JobSource, 'id' | 'fetchOpenings'>,
    { isManual }: CollectOptions = { isManual: false },
  ): Promise<SourceCollection> {
    const startedAt = this.now();
    const history = await this.runs.findRunsSinceLastOk(source.id);
    const earlier = history
      .filter(countsForSchedule)
      .map((earlierRun) => earlierRun.status);
    const setting = (await this.settings.findAll()).get(source.id);
    const sinceSwitch = history
      .filter((earlierRun) => countsSince(earlierRun, setting?.changedAt))
      .map((earlierRun) => earlierRun.status);

    let status: RunStatus;
    let found = 0;
    let registered: RegisteredOpenings = {
      added: [],
      updated: 0,
      closed: 0,
      reopened: 0,
    };
    let error: string | null = null;
    let cause: unknown;
    try {
      const openings = await source.fetchOpenings();
      found = openings.length;
      const open = await this.countOpenOpenings.execute(source.id);
      status = statusOfRead({ found, open, isManual }, sinceSwitch);
      if (status === 'ok') {
        registered = await this.registerOpenings.execute({
          sourceId: source.id,
          openings: openings.map(toPublished),
          now: startedAt,
        });
      }
    } catch (thrown) {
      if (thrown instanceof ReadStoppedError) throw thrown;
      status = 'failed';
      error = errorText(thrown);
      cause = thrown;
    }

    const run: SourceRun = {
      sourceId: source.id,
      startedAt,
      finishedAt: this.now(),
      status,
      found,
      added: registered.added.length,
      updated: registered.updated,
      closed: registered.closed,
      reopened: registered.reopened,
      error,
      isManual,
    };
    await this.runs.save(run);
    return {
      run,
      firstOk: isFirstOkRun(status, earlier),
      incident: countsForSchedule(run)
        ? findIncidentChange(status, earlier)
        : null,
      added: registered.added,
      cause,
    };
  }
}

/** Only the message: a stack or a response body must not be saved. */
function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return error.message || error.name;
}

/** A field of the port that is not here does not compile. */
function toPublished(opening: CollectedOpening): PublishedOpening {
  return {
    externalId: opening.externalId,
    title: opening.title,
    company: opening.company,
    location: opening.location,
    country: opening.country,
    acceptedFrom: opening.acceptedFrom,
    language: opening.language,
    category: opening.category,
    remote: opening.remote,
    description: opening.description,
    postedAt: opening.postedAt,
    closesAt: opening.closesAt,
    url: opening.url,
    sourceUpdatedAt: opening.sourceUpdatedAt,
  } satisfies Record<keyof Omit<CollectedOpening, 'sourceId'>, unknown>;
}
