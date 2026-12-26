import type { AttemptResult } from '../../domain/attempt-rules.js';
import type { AnalysisVersions } from '../../domain/pending-analysis.js';
import type { TokenUsage } from './job-reader.port.js';

export const ATTEMPT_HISTORY = Symbol('ATTEMPT_HISTORY');

export interface NewAttempt extends AnalysisVersions {
  model: string;
  attemptedAt: Date;
}

export interface StoredAttempt extends AnalysisVersions {
  result: AttemptResult;
  attemptedAt: Date;
}

/** Every request to the AI, good or bad, without what it said. */
export interface AttemptHistory {
  /**
   * Saves an attempt as `unfinished`, and gives its id. It goes before the
   * request, so one that is paid is counted whatever happens later.
   */
  start(attempt: NewAttempt): Promise<number>;

  finish(
    id: number,
    result: AttemptResult,
    tokens: TokenUsage | null,
  ): Promise<void>;

  /** The ones of these openings with that profile and model, in any order. */
  find(
    openingIds: readonly number[],
    profileVersion: string,
    model: string,
  ): Promise<StoredAttempt[]>;

  /**
   * Of any opening, the oldest first: the ones after the last that ended with
   * one of `WORKING_RESULTS`, or all if none did.
   */
  findSinceWorked(): Promise<StoredAttempt[]>;

  /** Of any opening, with that time included. */
  countSince(time: Date): Promise<number>;
}
