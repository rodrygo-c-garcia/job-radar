import type { Match } from './opening';

export type RequirementStatus = 'missing' | 'partial' | 'met';

export interface Requirement {
  text: string;
  importance: 'required' | 'desirable';
  status: RequirementStatus;
  /** What in the profile proves it. Empty when it is missing. */
  evidence: string;
}

/** The API can add groups that the panel does not know yet. */
export interface ScoreGroup {
  name: string;
  points: number;
  maximum: number;
}

/** Everything that explains a score. */
export interface Explanation extends Match {
  /** Null when there is no profile to compare with. */
  isProfileOutdated: boolean | null;
  isContentOutdated: boolean;
  groups: ScoreGroup[];
  requirements: Requirement[];
  warnings: string[];
  cvHighlights: string[];
  /** The id of a case of the portfolio. */
  bestCase: string | null;
  bestCaseUrl: string | null;
}
