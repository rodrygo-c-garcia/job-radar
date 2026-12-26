import type { CollectSourcesUseCase } from '../../../collection/application/use-cases/collect-sources.use-case.js';
import type { StoredOpening } from '../../../openings/application/ports/opening-reader.port.js';
import { groupSameJobs } from '../../../openings/application/same-job.js';
import type { FindOpeningsByIdUseCase } from '../../../openings/application/use-cases/find-openings-by-id.use-case.js';
import type { ListOpeningsUseCase } from '../../../openings/application/use-cases/list-openings.use-case.js';
import {
  ATTEMPT_LIMITS,
  attemptsLeft,
  canBeTried,
  startOfDay,
} from '../../domain/attempt-rules.js';
import {
  ANALYZED_TOPICS,
  type AnalysisVersions,
  type ComparedOpening,
  findMissing,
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
  /** With the current profile and content. */
  attempts: StoredAttempt[];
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
    if (this.retryAt && this.dependencies.now() < this.retryAt) return;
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
   * The openings of the next job to ask for, or null. On its way it gives the
   * stored readings to the openings that can use them.
   */
  private async findNext(): Promise<[Candidate, ...Candidate[]] | null> {
    const { profile, now } = this.dependencies;
    const candidates = await this.findCandidates();
    let next: [Candidate, ...Candidate[]] | null = null;
    for (const job of groupJobs(candidates, profile.version)) {
      const { reusable, unread } = findMissing(job, profile.version);
      for (const { opening, from } of reusable) {
        // A stored reading that is damaged is as if it was not there.
        if (!(await this.reuse(opening, from))) unread.push(opening);
      }
      const [first, ...twins] = unread;
      if (next || !first) continue;
      const attempts = unread.flatMap((one) => one.attempts);
      if (canBeTried(attempts, now())) next = [first, ...twins];
    }
    return next;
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
    const tried = await attempts.find(ids, profile.version);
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
  ): Promise<boolean> {
    const { analyses, saveAnalysis, profile, reporter } = this.dependencies;
    const source = await analyses.find(from);
    if (!source) return false;
    const { model, reading } = source;
    await saveAnalysis.execute({ opening, profile, model, reading });
    reporter.reused(opening.id, from.openingId);
    return true;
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
  private async ask(job: [Candidate, ...Candidate[]]): Promise<boolean> {
    const { reader, profile, attempts, saveAnalysis, reporter, now } =
      this.dependencies;
    const [opening, ...twins] = job;
    const ids = job.map(({ id }) => id);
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
      const tried = [
        ...job.flatMap((one) => one.attempts),
        { result: kind, attemptedAt },
      ];
      reporter.failed(ids, kind, reason, attemptsLeft(tried));
      // Without network or Gemini, the next opening would only lose an attempt.
      return kind !== 'temporary';
    }

    this.lastProblem = null;
    const { reading, corrections } = correctReading(
      result.reading,
      profile.profile,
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
