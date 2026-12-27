import type { StoredOpening } from '../../openings/application/ports/opening-reader.port.js';
import { isInHisCities } from '../../openings/application/place-names.js';
import type { Analysis } from '../domain/analysis.js';
import { type MatchScore, scoreJob } from '../domain/match-score.js';

/** Where a job is, for the rule of the places. */
export type JobPlace = Pick<StoredOpening, 'country' | 'location'>;

/**
 * The score of a reading with the rules of now, for the place that its opening
 * has now. One that nobody can find is not limited for its place.
 */
export function scoreAnalysis(
  {
    reading,
    yearsOfExperience,
  }: Pick<Analysis, 'reading' | 'yearsOfExperience'>,
  opening: JobPlace | undefined,
): MatchScore {
  return scoreJob(reading, {
    yearsOfExperience,
    isInHisCities: !opening || isInHisCities(opening),
  });
}
