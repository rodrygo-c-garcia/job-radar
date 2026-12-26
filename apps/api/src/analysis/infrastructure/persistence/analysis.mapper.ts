import type { Analysis } from '../../domain/analysis.js';
import type { AnalysisOrmEntity } from './analysis.orm-entity.js';
import { jobReadingSchema } from './job-reading.schema.js';

/** A row to write. The database gives the id. */
export type AnalysisRow = Omit<AnalysisOrmEntity, 'id'>;

export function toRow(analysis: Analysis): AnalysisRow {
  return {
    openingId: analysis.openingId,
    profileVersion: analysis.profileVersion,
    contentVersion: analysis.contentVersion,
    model: analysis.model,
    yearsOfExperience: analysis.yearsOfExperience,
    reading: analysis.reading,
    score: analysis.score,
    level: analysis.level,
    rulesVersion: analysis.rulesVersion,
    analyzedAt: analysis.analyzedAt,
  };
}

/** Throws when the reading does not fit, naming its fields and no value. */
export function toAnalysis(entity: AnalysisOrmEntity): Analysis {
  const reading = jobReadingSchema.safeParse(entity.reading);
  if (!reading.success) {
    const problems = reading.error.issues.map(
      ({ path, message }) => `${path.join('.') || 'the reading'}: ${message}`,
    );
    throw new Error(problems.join('; '));
  }
  return {
    openingId: entity.openingId,
    profileVersion: entity.profileVersion,
    contentVersion: entity.contentVersion,
    model: entity.model,
    yearsOfExperience: entity.yearsOfExperience,
    reading: reading.data,
    score: entity.score,
    level: entity.level,
    rulesVersion: entity.rulesVersion,
    analyzedAt: entity.analyzedAt,
  };
}
