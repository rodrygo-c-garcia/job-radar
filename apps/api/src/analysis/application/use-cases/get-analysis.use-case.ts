import type { FindMarksUseCase } from '../../../openings/application/use-cases/find-marks.use-case.js';
import type { FindOpeningsByIdUseCase } from '../../../openings/application/use-cases/find-openings-by-id.use-case.js';
import type { FindSameJobUseCase } from '../../../openings/application/use-cases/find-same-job.use-case.js';
import type { GetOpeningUseCase } from '../../../openings/application/use-cases/get-opening.use-case.js';
import { scoreJob } from '../../domain/match-score.js';
import { findUsableProfile, freshnessOf } from '../analysis-freshness.js';
import { chooseAnalysis } from '../job-analysis.js';
import type { AnalysisRepository } from '../ports/analysis-repository.port.js';
import type { GetCandidateProfileUseCase } from './get-candidate-profile.use-case.js';
import type { ListedAnalysis } from './list-analyses.use-case.js';

export interface ExplainedAnalysis extends ListedAnalysis {
  /** Null without a best case, or when the current profile does not have it. */
  bestCaseUrl: string | null;
}

/**
 * The current analysis of an opening, or the one of another posting of its job.
 * Null when none has it.
 */
export class GetAnalysisUseCase {
  constructor(
    private readonly analyses: Pick<AnalysisRepository, 'listCurrent'>,
    private readonly getOpening: Pick<GetOpeningUseCase, 'execute'>,
    private readonly findSameJob: Pick<FindSameJobUseCase, 'execute'>,
    private readonly findMarks: Pick<FindMarksUseCase, 'execute'>,
    private readonly findOpenings: Pick<FindOpeningsByIdUseCase, 'execute'>,
    private readonly getProfile: Pick<GetCandidateProfileUseCase, 'execute'>,
  ) {}

  async execute(openingId: number): Promise<ExplainedAnalysis | null> {
    const opening = await this.getOpening.execute(openingId);
    if (!opening) return null;
    const sameJob = await this.findSameJob.execute(opening);
    // Its own first.
    const ids = [opening.id, ...sameJob.map((twin) => twin.openingId)];
    const current = await this.analyses.listCurrent(ids);
    const stored = new Map(current.map((one) => [one.openingId, one]));
    const analysis = chooseAnalysis(ids, stored)?.analysis;
    if (!analysis) return null;

    // Each posting has its own text, so it is compared with the one analyzed.
    const [source] =
      analysis.openingId === opening.id
        ? [opening]
        : await this.findOpenings.execute([analysis.openingId]);
    if (!source) return null;

    const [marks, profile] = await Promise.all([
      this.findMarks.execute([ids]),
      findUsableProfile(this.getProfile),
    ]);
    const mark = marks.get(opening.id);
    if (!mark) return null;
    return {
      analysis,
      opening,
      mark,
      sameJob,
      ...freshnessOf(analysis, source, profile),
      match: scoreJob(analysis.reading, analysis),
      bestCaseUrl:
        profile?.caseUrls.get(analysis.reading.bestCase ?? '') ?? null,
    };
  }
}
