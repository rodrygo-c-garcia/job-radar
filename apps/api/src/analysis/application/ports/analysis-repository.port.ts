import type { Analysis } from '../../domain/analysis.js';
import type { MatchLevel, MatchScore } from '../../domain/match-score.js';
import type {
  AnalysisVersions,
  StoredVersions,
} from '../../domain/pending-analysis.js';

export const ANALYSIS_REPOSITORY = Symbol('ANALYSIS_REPOSITORY');

/** An analysis must pass every filter given. */
export interface AnalysisFilters {
  openingIds: readonly number[];
  /** Any of these. */
  levels?: readonly MatchLevel[];
}

export interface FoundAnalyses {
  /** One page, best score first. With equal scores, highest opening id first. */
  items: Analysis[];
  /** How many analyses pass the filters, in every page. */
  total: number;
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
 * there, but the total of a list still counts it.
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

  findCurrent(openingId: number): Promise<Analysis | null>;

  /**
   * The current one of each of these openings, in any order. It is asked every
   * minute, so a reading that does not fit is left out without a report.
   */
  findCurrentOf(openingIds: readonly number[]): Promise<Analysis[]>;

  /** Only the current analysis of each opening. */
  listCurrent(
    filters: AnalysisFilters,
    page: { limit: number; offset: number },
  ): Promise<FoundAnalyses>;

  /** Scores again the analyses made with other rules, current or not. */
  rescore(
    rulesVersion: number,
    score: (analysis: Analysis) => MatchScore,
  ): Promise<RescoredAnalyses>;
}
