import type { Analysis } from '../../domain/analysis.js';
import type { MatchLevel, MatchScore } from '../../domain/match-score.js';
import type {
  AnalysisVersions,
  StoredVersions,
} from '../../domain/pending-analysis.js';

export const ANALYSIS_REPOSITORY = Symbol('ANALYSIS_REPOSITORY');

/** The current analysis of an opening, also when its reading does not fit. */
export interface CurrentAnalysis {
  openingId: number;
  /** The stored ones, which can still be of the rules before a change. */
  score: number;
  level: MatchLevel;
  /** Null when the stored reading does not fit. */
  analysis: Analysis | null;
}

export interface RescoredAnalyses {
  /** How many had other rules. */
  rescored: number;
  /** How many of them have now another score or level. */
  changed: number;
}

/**
 * The current analysis of an opening is the latest one, whatever its versions.
 * A stored reading that does not fit is reported and left out, as if it was not
 * there, except in `listCurrent`.
 */
export interface AnalysisRepository {
  /** Replaces the one with the same opening, profile and content. */
  save(analysis: Analysis): Promise<void>;

  find(versions: AnalysisVersions): Promise<Analysis | null>;

  /**
   * Of every analysis of these openings, the oldest first. The last one of an
   * opening is its current one. A reading that does not fit is not reported.
   */
  findVersions(openingIds: readonly number[]): Promise<StoredVersions[]>;

  /**
   * The current one of each of these openings, in any order. It is asked every
   * minute, so a reading that does not fit is left out without a report.
   */
  findCurrentOf(openingIds: readonly number[]): Promise<Analysis[]>;

  /**
   * The current one of each of these openings, in any order. One with a reading
   * that does not fit is reported and comes without it, so a list counts it.
   */
  listCurrent(openingIds: readonly number[]): Promise<CurrentAnalysis[]>;

  /**
   * Scores again the analyses made with other rules, current or not. It gives
   * them in pages, and `score` answers one score for each, in the same order.
   */
  rescore(
    rulesVersion: number,
    score: (analyses: readonly Analysis[]) => Promise<MatchScore[]>,
  ): Promise<RescoredAnalyses>;
}
