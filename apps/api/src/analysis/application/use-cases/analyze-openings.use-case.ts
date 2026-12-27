import type { CollectSourcesUseCase } from '../../../collection/application/use-cases/collect-sources.use-case.js';
import type { StoredOpening } from '../../../openings/application/ports/opening-reader.port.js';
import { groupSameJobs } from '../../../openings/application/same-job.js';
import type { FindOpeningsByIdUseCase } from '../../../openings/application/use-cases/find-openings-by-id.use-case.js';
import type { ListOpeningsUseCase } from '../../../openings/application/use-cases/list-openings.use-case.js';
import {
  ATTEMPT_LIMITS,
  attemptsLeft,
  canBeTried,
  isServiceReady,
  outsideFailures,
  serviceWaitMs,
  startOfDay,
} from '../../domain/attempt-rules.js';
import {
  ANALYZED_TOPICS,
  type AnalysisVersions,
  type ComparedOpening,
  findMissing,
  lacksWorkplace,
} from '../../domain/pending-analysis.js';
import { correctReading } from '../../domain/reading-corrections.js';
import { contentVersionOf } from '../content-version.js';
import type { AnalysisReporter } from '../ports/analysis-reporter.port.js';
import type { AnalysisRepository } from '../ports/analysis-repository.port.js';
import type {
  AttemptHistory,
  StoredAttempt,
} from '../ports/attempt-history.port.js';
import type { JobReader } from '../ports/job-reader.port.js';
import type { CurrentProfile } from './get-candidate-profile.use-case.js';
import type { SaveAnalysisUseCase } from './save-analysis.use-case.js';

interface Candidate extends StoredOpening, ComparedOpening {
  /** Among all, the newest posting first. */
  position: number;
  /** With the current profile, content and model. */
  attempts: StoredAttempt[];
}

/** One request, about one opening, whose reading is also of its twins. */
interface PendingRequest {
  opening: Candidate;
  twins: Candidate[];
}

export interface AnalyzeOpeningsDependencies {
  listOpenings: Pick<ListOpeningsUseCase, 'execute'>;
  findOpenings: Pick<FindOpeningsByIdUseCase, 'execute'>;
  collection: Pick<CollectSourcesUseCase, 'isRunning'>;
  reader: JobReader;
  /** The same one while the app runs. */
  profile: CurrentProfile;
  analyses: Pick<AnalysisRepository, 'find' | 'findVersions'>;
  saveAnalysis: Pick<SaveAnalysisUseCase, 'execute'>;
  attempts: AttemptHistory;
  reporter: AnalysisReporter;
  now: () => Date;
}

/** Asks the AI for the openings that have no analysis, one at a time. */
export class AnalyzeOpeningsUseCase {
  private running: Promise<void> | null = null;
  private stopping = false;
  private readonly stopRequest = new AbortController();
  /** Only here: a restart can bring other settings, so it does not wait. */
  private retryAt: Date | null = null;
  private lastProblem: string | null = null;
  private lastFullDay: number | null = null;
  private toldAskedAgain = false;

  constructor(private readonly dependencies: AnalyzeOpeningsDependencies) {}

  /**
   * One round, so it can be called often. It ends when nothing is pending or
   * the rest has to wait. Does nothing while another round or a collection
   * runs, or after `stop`. Rejects only when the database fails.
   */
  async execute(): Promise<void> {
    if (this.stopping || this.running) return;
    this.running = this.analyzePending();
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }

  /**
   * Skips the rest, for good, and waits for the current request. After
   * `patienceMs` it is cut, and tried again after the next start.
   */
  async stop(patienceMs: number): Promise<void> {
    this.stopping = true;
    const timer = setTimeout(() => this.stopRequest.abort(), patienceMs);
    // Whoever started the round gets its error.
    await this.running?.catch(() => undefined);
    clearTimeout(timer);
  }

  private get canGoOn(): boolean {
    return !this.stopping && !this.dependencies.collection.isRunning;
  }

  private async analyzePending(): Promise<void> {
    while (this.canGoOn) {
      // Again each time: an opening can change or close during a request.
      const next = await this.findNext();
      if (!next || (await this.isDayFull())) return;
      // It may have changed during the searches above.
      if (!this.canGoOn) return;
      if (!(await this.ask(next))) return;
    }
  }

  /**
   * The next request, or null when there is none or it has to wait. On its way
   * it gives the stored readings to the openings that can use them.
   */
  private async findNext(): Promise<PendingRequest | null> {
    const { profile, attempts, now } = this.dependencies;
    const requests: PendingRequest[] = [];
    let askedAgain = 0;
    for (const job of groupJobs(await this.findCandidates(), profile.version)) {
      const { reusable, unread } = findMissing(job, profile.version);
      for (const { opening, from } of reusable) await this.reuse(opening, from);
      if (unread.some((one) => lacksWorkplace(one, profile.version))) {
        askedAgain++;
      }
      for (const opening of unread) {
        if (!canBeTried(opening.attempts, now())) continue;
        const twins = unread.filter((one) => one !== opening);
        requests.push({ opening, twins });
      }
    }
    this.tellAskedAgain(askedAgain);
    if (requests.length === 0) return null;

    if (this.retryAt && now() < this.retryAt) return null;
    const sinceWorked = await attempts.findSinceWorked();
    if (!isServiceReady(sinceWorked, now())) return null;
    return chooseRequest(requests, sinceWorked.at(-1));
  }

  private tellAskedAgain(jobs: number): void {
    if (jobs === 0 || this.toldAskedAgain) return;
    this.dependencies.reporter.askedAgain(jobs);
    this.toldAskedAgain = true;
  }

  private async findCandidates(): Promise<Candidate[]> {
    const { listOpenings, findOpenings, analyses, attempts, profile } =
      this.dependencies;
    const { items } = await listOpenings.execute({
      status: 'open',
      topics: ANALYZED_TOPICS,
      acceptedPlace: true,
    });
    if (items.length === 0) return [];

    const ids = items.map(({ id }) => id);
    // The list has no descriptions.
    const openings = await findOpenings.execute(ids);
    const versions = await analyses.findVersions(ids);
    const tried = await attempts.find(
      ids,
      profile.version,
      this.dependencies.reader.model,
    );
    return openings
      .map((opening) => {
        const contentVersion = contentVersionOf(opening);
        return {
          ...opening,
          position: ids.indexOf(opening.id),
          contentVersion,
          analyses: versions.filter((one) => one.openingId === opening.id),
          attempts: tried.filter(
            (one) =>
              one.openingId === opening.id &&
              one.contentVersion === contentVersion,
          ),
        };
      })
      .toSorted(byPosition);
  }

  private async reuse(
    opening: Candidate,
    from: AnalysisVersions,
  ): Promise<void> {
    const { analyses, saveAnalysis, profile, reporter } = this.dependencies;
    const source = await analyses.find(from);
    // Somebody took it away since the search. The next one knows it.
    if (!source) return;
    const { model, reading } = source;
    await saveAnalysis.execute({ opening, profile, model, reading });
    reporter.reused(opening.id, from.openingId);
  }

  private async isDayFull(): Promise<boolean> {
    const { attempts, reporter, now } = this.dependencies;
    const { maxPerDay } = ATTEMPT_LIMITS;
    const day = startOfDay(now());
    if ((await attempts.countSince(day)) < maxPerDay) return false;
    if (this.lastFullDay !== day.getTime()) reporter.dayFull(maxPerDay);
    this.lastFullDay = day.getTime();
    return true;
  }

  /** Whether the round can go on. */
  private async ask({ opening, twins }: PendingRequest): Promise<boolean> {
    const { reader, profile, attempts, saveAnalysis, reporter, now } =
      this.dependencies;
    const attemptedAt = now();
    // First of all: if this fails, nothing is asked nor paid.
    const attemptId = await attempts.start({
      openingId: opening.id,
      profileVersion: profile.version,
      contentVersion: opening.contentVersion,
      model: reader.model,
      attemptedAt,
    });
    const result = await reader.read(
      opening,
      profile.profile,
      this.stopRequest.signal,
    );

    if (result.status === 'failed') {
      const { kind, reason, tokens } = result;
      if (kind === 'settings') {
        // Before the database can fail, or it would be asked every minute.
        this.waitForSettings(reason);
        await attempts.finish(attemptId, kind, tokens);
        return false;
      }
      await attempts.finish(attemptId, kind, tokens);
      if (kind === 'temporary') {
        const waitMs = serviceWaitMs(await attempts.findSinceWorked());
        reporter.serviceFailed(opening.id, reason, waitMs);
        return false;
      }
      const tried = [...opening.attempts, { result: kind, attemptedAt }];
      reporter.failed(opening.id, kind, reason, attemptsLeft(tried, now()));
      return true;
    }

    this.lastProblem = null;
    const { reading, corrections } = correctReading(
      result.reading,
      profile.profile,
      opening,
    );
    const save = (one: Candidate) =>
      saveAnalysis.execute({
        opening: one,
        profile,
        model: reader.model,
        reading,
      });
    // The attempt ends after them. If the app stops in the middle, the analysis
    // of the first is enough to never ask again, and only the tokens are lost.
    const analysis = await save(opening);
    for (const twin of twins) await save(twin);
    await attempts.finish(attemptId, 'read', result.tokens);
    const ids = [opening, ...twins].map(({ id }) => id);
    reporter.analyzed(ids, analysis, corrections, result.tokens);
    return true;
  }

  private waitForSettings(reason: string): void {
    const { now, reporter } = this.dependencies;
    this.retryAt = new Date(now().getTime() + ATTEMPT_LIMITS.settingsWaitMs);
    if (reason !== this.lastProblem) reporter.settingsFailed(reason);
    this.lastProblem = reason;
  }
}

/**
 * The one with fewest failures that are not of its opening, so one that always
 * fails does not stop the rest. With as many, the newest one. After a failure of
 * the settings it takes another opening, in case only that one causes it.
 */
function chooseRequest(
  requests: readonly PendingRequest[],
  latest: StoredAttempt | undefined,
): PendingRequest | null {
  const avoided = latest?.result === 'settings' ? latest.openingId : null;
  const others = requests.filter(({ opening }) => opening.id !== avoided);
  const [first] = (others.length > 0 ? others : requests).toSorted(
    ({ opening: one }, { opening: other }) =>
      outsideFailures(one.attempts) - outsideFailures(other.attempts) ||
      byPosition(one, other),
  );
  return first ?? null;
}

/** The jobs and the openings of each one, both with the newest first. */
function groupJobs(
  candidates: readonly Candidate[],
  profileVersion: string,
): Candidate[][] {
  const wasRead = ({ analyses }: Candidate) =>
    analyses.some((one) => one.profileVersion === profileVersion);
  // Those first, so a new opening does not take the twin of a read one.
  const jobs = groupSameJobs([
    ...candidates.filter(wasRead),
    ...candidates.filter((one) => !wasRead(one)),
  ]);
  return jobs
    .map((job) => job.toSorted(byPosition))
    .toSorted(([one], [other]) => byPosition(one!, other!));
}

function byPosition(one: Candidate, other: Candidate): number {
  return one.position - other.position;
}
