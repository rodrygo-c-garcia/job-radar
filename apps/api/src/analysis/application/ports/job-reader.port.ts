import type { CandidateProfile } from '../../domain/candidate-profile.js';
import type { JobReading } from '../../domain/job-reading.js';
import type { OpeningContent } from '../../domain/opening-content.js';

/** Null when there is no AI set, or no profile to compare with. */
export const JOB_READER = Symbol('JOB_READER');

/**
 * Why there is no reading:
 * - `temporary`: the network or the AI. The same request can work later.
 * - `settings`: the key, the model, the billing or the request itself. No
 *   opening works until somebody acts.
 * - `invalid`: the answer is not a reading or is not complete, or the opening
 *   is too long. The same request would most likely fail again, and be paid.
 * - `refused`: the AI blocks the content of this opening.
 */
export type ReadingFailureKind =
  'temporary' | 'settings' | 'invalid' | 'refused';

/** What a request costs. */
export interface TokenUsage {
  input: number;
  output: number;
  /** What the AI thought before it answered. */
  thought: number;
}

export type ReadingResult =
  | {
      status: 'read';
      /**
       * It has the right shape, but nobody compared it with the profile yet:
       * `correctReading` does it before the reading is used.
       */
      reading: JobReading;
      /** Null when the AI does not tell it. */
      tokens: TokenUsage | null;
    }
  | {
      status: 'failed';
      kind: ReadingFailureKind;
      /** For the log: no key, no profile, and nothing of the answer. */
      reason: string;
      /** Null also when there was no answer. */
      tokens: TokenUsage | null;
    };

/** An AI that compares one opening with one profile. */
export interface JobReader {
  /** Stored with each analysis. */
  readonly model: string;

  /**
   * A problem of the AI does not reject: the result tells it. With `stop`, the
   * request ends at once as a `temporary` failure, but it can still be paid.
   */
  read(
    opening: OpeningContent,
    profile: CandidateProfile,
    stop?: AbortSignal,
  ): Promise<ReadingResult>;
}
