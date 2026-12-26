import type { GetOpeningUseCase } from '../../../openings/application/use-cases/get-opening.use-case.js';
import { scoreJob, type MatchScore } from '../../domain/match-score.js';
import { findUsableProfile, freshnessOf } from '../analysis-freshness.js';
import type { AnalysisRepository } from '../ports/analysis-repository.port.js';
import type { GetCandidateProfileUseCase } from './get-candidate-profile.use-case.js';
import type { ListedAnalysis } from './list-analyses.use-case.js';

export interface ExplainedAnalysis extends ListedAnalysis {
  /** With the current rules, so the groups and brakes explain this score. */
  match: MatchScore;
  /** Null without a best case, or when the current profile does not have it. */
  bestCaseUrl: string | null;
}

/** The current analysis of an opening, or null when it has none. */
export class GetAnalysisUseCase {
  constructor(
    private readonly analyses: Pick<AnalysisRepository, 'findCurrent'>,
    private readonly getOpening: Pick<GetOpeningUseCase, 'execute'>,
    private readonly getProfile: Pick<GetCandidateProfileUseCase, 'execute'>,
  ) {}

  async execute(openingId: number): Promise<ExplainedAnalysis | null> {
    const opening = await this.getOpening.execute(openingId);
    if (!opening) return null;
    const analysis = await this.analyses.findCurrent(opening.id);
    if (!analysis) return null;

    const profile = await findUsableProfile(this.getProfile);
    return {
      analysis,
      opening,
      ...freshnessOf(analysis, opening, profile),
      match: scoreJob(analysis.reading, analysis),
      bestCaseUrl:
        profile?.caseUrls.get(analysis.reading.bestCase ?? '') ?? null,
    };
  }
}
