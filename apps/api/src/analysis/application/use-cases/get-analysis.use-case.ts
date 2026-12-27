import type { FindMarksUseCase } from '../../../openings/application/use-cases/find-marks.use-case.js';
import type { FindOpeningsByIdUseCase } from '../../../openings/application/use-cases/find-openings-by-id.use-case.js';
import type { FindSameJobUseCase } from '../../../openings/application/use-cases/find-same-job.use-case.js';
import type { GetOpeningUseCase } from '../../../openings/application/use-cases/get-opening.use-case.js';
import { findUsableProfile, freshnessOf } from '../analysis-freshness.js';
import { scoreAnalysis } from '../analysis-score.js';
import { chooseAnalysis } from '../job-analysis.js';
import type { AnalysisRepository } from '../ports/analysis-repository.port.js';
import type { GetCandidateProfileUseCase } from './get-candidate-profile.use-case.js';
import type { ListedAnalysis } from './list-analyses.use-case.js';

export interface ExplainedAnalysis extends ListedAnalysis {
  /** Null without a best case, or when the current profile does not have it. */
  bestCaseUrl: string | null;
}

/**
 * The analysis of the job of an opening, its own one first when it is of what the
 * opening says now. Null when no posting of the job has one.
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
    // Each posting has its own text, so it is compared with the one analyzed.
    const analyzed = await this.findOpenings.execute([...stored.keys()]);
    const openings = new Map(analyzed.map((one) => [one.id, one]));
    const analysis = chooseAnalysis(ids, stored, openings)?.analysis;
    const source = analysis && openings.get(analysis.openingId);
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
      match: scoreAnalysis(analysis, source),
      bestCaseUrl:
        profile?.caseUrls.get(analysis.reading.bestCase ?? '') ?? null,
    };
  }
}
