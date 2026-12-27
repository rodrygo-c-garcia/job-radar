import type { Analysis } from '../domain/analysis.js';
import type { OpeningContent } from '../domain/opening-content.js';
import { contentVersionOf } from './content-version.js';
import type {
  CurrentProfile,
  GetCandidateProfileUseCase,
} from './use-cases/get-candidate-profile.use-case.js';

/** Whether something changed since an analysis was made. */
export interface AnalysisFreshness {
  /** Null when there is no profile to compare with. */
  isProfileOutdated: boolean | null;
  isContentOutdated: boolean;
}

export function freshnessOf(
  analysis: Analysis,
  opening: OpeningContent,
  profile: Pick<CurrentProfile, 'version'> | null,
): AnalysisFreshness {
  return {
    isProfileOutdated: profile && profile.version !== analysis.profileVersion,
    isContentOutdated: contentVersionOf(opening) !== analysis.contentVersion,
  };
}

/**
 * Null also when a file of the profile is wrong: the stored analyses must still
 * be read, and the app already told the problem at start.
 */
export async function findUsableProfile(
  getProfile: Pick<GetCandidateProfileUseCase, 'execute'>,
): Promise<CurrentProfile | null> {
  try {
    return await getProfile.execute();
  } catch {
    return null;
  }
}
