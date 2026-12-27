import type { Analysis } from '../../domain/analysis.js';
import type { ReadingCorrections } from '../../domain/reading-corrections.js';
import type { ReadingFailureKind, TokenUsage } from './job-reader.port.js';

/** Tells what the analysis of the openings does. Nothing of what it reads. */
export interface AnalysisReporter {
  /** One request read these openings, which are the same job. */
  analyzed(
    openingIds: readonly number[],
    analysis: Analysis,
    corrections: ReadingCorrections,
    tokens: TokenUsage | null,
  ): void;

  /**
   * These jobs were read before the AI said how and from where a job is done,
   * and need one request each. Once while the app runs.
   */
  askedAgain(jobs: number): void;

  /** Without a request. Both ids are equal when a change was undone. */
  reused(openingId: number, readOpeningId: number): void;

  /** The problem is of this opening. */
  failed(
    openingId: number,
    kind: Extract<ReadingFailureKind, 'invalid' | 'refused'>,
    reason: string,
    attemptsLeft: number,
  ): void;

  /** For a while. Every opening waits this time. */
  serviceFailed(openingId: number, reason: string, waitMs: number): void;

  /** Nothing works until somebody acts. Once for each problem. */
  settingsFailed(reason: string): void;

  /** Once a day. */
  dayFull(maxPerDay: number): void;
}
