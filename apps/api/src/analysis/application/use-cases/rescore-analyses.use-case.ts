import { scoreJob } from '../../domain/match-score.js';
import { SCORE_RULES } from '../../domain/score-rules.js';
import type {
  AnalysisRepository,
  RescoredAnalyses,
} from '../ports/analysis-repository.port.js';

/** Applies the current rules to the stored readings, without the AI. */
export class RescoreAnalysesUseCase {
  constructor(private readonly analyses: Pick<AnalysisRepository, 'rescore'>) {}

  execute(): Promise<RescoredAnalyses> {
    return this.analyses.rescore(SCORE_RULES.version, (analysis) =>
      scoreJob(analysis.reading, analysis),
    );
  }
}
