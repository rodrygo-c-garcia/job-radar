import type { Analysis } from '../../domain/analysis.js';
import type { MatchLevel, MatchScore } from '../../domain/match-score.js';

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

  findCurrent(openingId: number): Promise<Analysis | null>;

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
