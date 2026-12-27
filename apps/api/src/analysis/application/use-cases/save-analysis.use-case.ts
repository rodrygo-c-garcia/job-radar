import type { Analysis } from '../../domain/analysis.js';
import type { JobReading } from '../../domain/job-reading.js';
import type { OpeningContent } from '../../domain/opening-content.js';
import { type JobPlace, scoreAnalysis } from '../analysis-score.js';
import { contentVersionOf } from '../content-version.js';
import type { AnalysisRepository } from '../ports/analysis-repository.port.js';

export interface NewAnalysis {
  /** As it was sent, even if it changed since then. */
  opening: OpeningContent & JobPlace & { id: number };
  /** The one that was sent. */
  profile: { version: string; profile: { yearsOfExperience: number } };
  model: string;
  reading: JobReading;
}

/** Scores a reading and stores both, whatever the score. */
export class SaveAnalysisUseCase {
  constructor(
    private readonly analyses: Pick<AnalysisRepository, 'save'>,
    private readonly now: () => Date,
  ) {}

  async execute({
    opening,
    profile: { version, profile },
    model,
    reading,
  }: NewAnalysis): Promise<Analysis> {
    const { yearsOfExperience } = profile;
    const { score, level, rulesVersion } = scoreAnalysis(
      { reading, yearsOfExperience },
      opening,
    );
    const analysis: Analysis = {
      openingId: opening.id,
      profileVersion: version,
      contentVersion: contentVersionOf(opening),
      model,
      yearsOfExperience,
      reading,
      score,
      level,
      rulesVersion,
      analyzedAt: this.now(),
    };
    await this.analyses.save(analysis);
    return analysis;
  }
}
