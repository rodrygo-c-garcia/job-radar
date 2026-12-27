import type {
  MarkStatus,
  OpeningMark,
} from '../../../openings/application/opening-mark.js';
import type { ListedOpening } from '../../../openings/application/ports/opening-reader.port.js';
import {
  findSameJob,
  type OpeningJob,
  type SameJobLink,
} from '../../../openings/application/same-job.js';
import type { FindJobsUseCase } from '../../../openings/application/use-cases/find-jobs.use-case.js';
import type { FindMarksUseCase } from '../../../openings/application/use-cases/find-marks.use-case.js';
import type { FindOpeningsByIdUseCase } from '../../../openings/application/use-cases/find-openings-by-id.use-case.js';
import type { Analysis } from '../../domain/analysis.js';
import type { MatchLevel, MatchScore } from '../../domain/match-score.js';
import {
  findUsableProfile,
  freshnessOf,
  type AnalysisFreshness,
} from '../analysis-freshness.js';
import { scoreAnalysis } from '../analysis-score.js';
import { chooseAnalysis } from '../job-analysis.js';
import type {
  AnalysisRepository,
  CurrentAnalysis,
} from '../ports/analysis-repository.port.js';
import type { GetCandidateProfileUseCase } from './get-candidate-profile.use-case.js';

export interface ListedAnalysis extends AnalysisFreshness {
  /** Of the opening, or of one of `sameJob` when that is the one stored. */
  analysis: Analysis;
  /** With the current rules, so the groups and brakes explain this score. */
  match: MatchScore;
  opening: ListedOpening;
  /** What the candidate thinks of the job. */
  mark: OpeningMark;
  /** The other postings of the job. */
  sameJob: SameJobLink[];
}

export interface ListedAnalyses {
  items: ListedAnalysis[];
  /** How many jobs pass the filters, in every page. */
  total: number;
}

/** A job with an analysis, and what decides its place in the list. */
interface AnalyzedJob {
  job: OpeningJob;
  mark: OpeningMark;
  analysis: Analysis | null;
  match: MatchScore | null;
  score: number;
  scoreBeforeBrakes: number;
  level: MatchLevel;
}

/**
 * A page of the analyzed jobs, best score first. The twins and the score before
 * the brakes are not stored, so every current analysis is read and the page is
 * cut here. Only the descriptions that a page compares are read.
 */
export class ListAnalysesUseCase {
  constructor(
    private readonly analyses: Pick<AnalysisRepository, 'listCurrent'>,
    private readonly findJobs: Pick<FindJobsUseCase, 'execute'>,
    private readonly findMarks: Pick<FindMarksUseCase, 'execute'>,
    private readonly findOpenings: Pick<FindOpeningsByIdUseCase, 'execute'>,
    private readonly getProfile: Pick<GetCandidateProfileUseCase, 'execute'>,
  ) {}

  async execute(
    {
      status,
      levels,
      marks,
    }: {
      /** Of the openings. */
      status: 'open' | 'closed' | 'all';
      levels?: readonly MatchLevel[];
      /** Any of these. */
      marks?: readonly MarkStatus[];
    },
    { limit, offset }: { limit: number; offset: number },
  ): Promise<ListedAnalyses> {
    const jobs = await this.findJobs.execute(status);
    const ids = jobs.map((job) => job.map(({ id }) => id));
    const [current, markOfOpening] = await Promise.all([
      this.analyses.listCurrent(ids.flat()),
      this.findMarks.execute(ids),
    ]);
    const stored = new Map(current.map((one) => [one.openingId, one]));
    const found = jobs
      .flatMap((job) => {
        const chosen = chooseAnalysis(
          job.map(({ id }) => id),
          stored,
        );
        const mark = markOfOpening.get(job[0].id);
        return chosen && mark ? [toAnalyzedJob(job, mark, chosen)] : [];
      })
      .filter(({ level }) => !levels || levels.includes(level))
      .filter(({ mark }) => !marks || marks.includes(mark.status))
      .toSorted(byScore);

    // The total counts a damaged reading, so the pages do not move.
    const page = found.slice(offset, offset + limit);
    const [analyzed, profile] = await Promise.all([
      this.findOpenings.execute(
        page.flatMap(({ analysis }) => analysis?.openingId ?? []),
      ),
      findUsableProfile(this.getProfile),
    ]);
    const byId = new Map(analyzed.map((opening) => [opening.id, opening]));
    return {
      items: page.flatMap(({ job, mark, analysis, match }) => {
        const source = analysis && byId.get(analysis.openingId);
        if (!source || !match) return [];
        const [opening] = job;
        return {
          analysis,
          match,
          opening,
          mark,
          sameJob: findSameJob([job], opening.id),
          ...freshnessOf(analysis, source, profile),
        };
      }),
      total: found.length,
    };
  }
}

function toAnalyzedJob(
  job: OpeningJob,
  mark: OpeningMark,
  { analysis, score, level }: CurrentAnalysis,
): AnalyzedJob {
  const source = job.find(({ id }) => id === analysis?.openingId);
  const match = analysis && scoreAnalysis(analysis, source);
  return {
    job,
    mark,
    analysis,
    match,
    score: match?.score ?? score,
    scoreBeforeBrakes: match?.scoreBeforeBrakes ?? score,
    level: match?.level ?? level,
  };
}

/** The id decides between equal scores, so the pages are stable. */
function byScore(one: AnalyzedJob, other: AnalyzedJob): number {
  return (
    other.score - one.score ||
    other.scoreBeforeBrakes - one.scoreBeforeBrakes ||
    other.job[0].id - one.job[0].id
  );
}
