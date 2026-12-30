import type { FindOpeningsByIdUseCase } from '../../../openings/application/use-cases/find-openings-by-id.use-case.js';
import type { Analysis } from '../../domain/analysis.js';
import type {
  JobLevel,
  JobRequirement,
  Workplace,
} from '../../domain/job-reading.js';
import { attemptsLeft } from '../../domain/attempt-rules.js';
import type { BrakeName, MatchLevel } from '../../domain/match-score.js';
import { freshnessOf } from '../analysis-freshness.js';
import { type JobPlace, scoreAnalysis } from '../analysis-score.js';
import { contentVersionOf } from '../content-version.js';
import type { AnalysisRepository } from '../ports/analysis-repository.port.js';
import type { AttemptHistory } from '../ports/attempt-history.port.js';

/** The score of an opening, and what a message needs to explain it. */
export interface ExplainedMatch {
  score: number;
  level: MatchLevel;
  /** The ones that acted, the lowest limit first. */
  brakes: BrakeName[];
  requirements: JobRequirement[];
  /** The one of the job. `level` is the one of the score. */
  jobLevel: JobLevel;
  yearsRequired: number | null;
  /** The ones of the candidate. */
  yearsOfExperience: number;
  reason: string;
  warnings: string[];
  /** Null in a reading made before the AI was asked for it. */
  workplace: Workplace | null;
}

export interface OpeningMatch {
  openingId: number;
  /** Of its current analysis, also an outdated one. Null without any. */
  match: ExplainedMatch | null;
  /**
   * Whether that analysis is of the current content and profile. When the
   * analysis is off there is no current profile, so any of them is good.
   */
  isUpToDate: boolean;
  /**
   * The first request to the AI for its current content and profile, whatever
   * its result. Null without one, or when the analysis is off.
   */
  triedAt: Date | null;
  /**
   * Whether the AI can still be asked for its current content and profile. A
   * day without more requests does not change it, because the next one has its
   * own. False when the analysis is off.
   */
  hasRequestsLeft: boolean;
}

export interface FoundMatches {
  /** Whether the openings without an analysis are going to have one. */
  isOn: boolean;
  /** The ids that are not of an opening are left out. */
  openings: OpeningMatch[];
}

/** What the analysis knows of some openings, for the other modules. */
export class FindMatchesUseCase {
  constructor(
    private readonly analyses: Pick<AnalysisRepository, 'findCurrentOf'>,
    private readonly findOpenings: Pick<FindOpeningsByIdUseCase, 'execute'>,
    private readonly attempts: Pick<AttemptHistory, 'find'>,
    /**
     * The version of the profile and the model that read the openings while the
     * app runs, or null when the analysis is off. Not the files of now, because
     * nothing reads for them until a restart.
     */
    private readonly reader: { version: string; model: string } | null,
    private readonly now: () => Date,
  ) {}

  async execute(openingIds: readonly number[]): Promise<FoundMatches> {
    const { reader } = this;
    const [openings, analyses, attempts] = await Promise.all([
      this.findOpenings.execute(openingIds),
      this.analyses.findCurrentOf(openingIds),
      reader
        ? this.attempts.find(openingIds, reader.version, reader.model)
        : [],
    ]);
    return {
      isOn: reader !== null,
      openings: openings.map((opening) => {
        const contentVersion = contentVersionOf(opening);
        const analysis = analyses.find((one) => one.openingId === opening.id);
        const tried = attempts.filter(
          (one) =>
            one.openingId === opening.id &&
            one.contentVersion === contentVersion,
        );
        const times = tried.map(({ attemptedAt }) => attemptedAt.getTime());
        return {
          openingId: opening.id,
          match: analysis ? explain(analysis, opening) : null,
          isUpToDate:
            analysis !== undefined &&
            isUpToDate(freshnessOf(analysis, opening, reader)),
          triedAt: times.length > 0 ? new Date(Math.min(...times)) : null,
          hasRequestsLeft:
            reader !== null && attemptsLeft(tried, this.now()) > 0,
        };
      }),
    };
  }
}

function isUpToDate({
  isProfileOutdated,
  isContentOutdated,
}: ReturnType<typeof freshnessOf>): boolean {
  return !isProfileOutdated && !isContentOutdated;
}

function explain(analysis: Analysis, opening: JobPlace): ExplainedMatch {
  const { reading, yearsOfExperience } = analysis;
  // As in the API: the stored score can still be of the rules before a change.
  const { score, level, brakes } = scoreAnalysis(analysis, opening);
  return {
    score,
    level,
    brakes: brakes.map(({ name }) => name),
    requirements: reading.requirements,
    jobLevel: reading.level,
    yearsRequired: reading.yearsRequired,
    yearsOfExperience,
    reason: reading.reason,
    warnings: reading.warnings,
    workplace: reading.workplace,
  };
}
