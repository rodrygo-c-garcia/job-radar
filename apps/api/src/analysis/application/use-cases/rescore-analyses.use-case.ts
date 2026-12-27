import type { FindOpeningsByIdUseCase } from '../../../openings/application/use-cases/find-openings-by-id.use-case.js';
import { SCORE_RULES } from '../../domain/score-rules.js';
import { scoreAnalysis } from '../analysis-score.js';
import type {
  AnalysisRepository,
  RescoredAnalyses,
} from '../ports/analysis-repository.port.js';

/** Applies the current rules to the stored readings, without the AI. */
export class RescoreAnalysesUseCase {
  constructor(
    private readonly analyses: Pick<AnalysisRepository, 'rescore'>,
    private readonly findOpenings: Pick<FindOpeningsByIdUseCase, 'execute'>,
  ) {}

  execute(): Promise<RescoredAnalyses> {
    return this.analyses.rescore(SCORE_RULES.version, async (analysis) => {
      const [opening] = await this.findOpenings.execute([analysis.openingId]);
      return scoreAnalysis(analysis, opening);
    });
  }
}
