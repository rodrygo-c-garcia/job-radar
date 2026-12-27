import type { JobReading } from './job-reading.js';
import type { MatchLevel } from './match-score.js';

/** An opening read by the AI for one profile, with the score of that reading. */
export interface Analysis {
  openingId: number;
  /** Of the profile that was sent. */
  profileVersion: string;
  /** Of the content of the opening that was sent. */
  contentVersion: string;
  /** The AI model that made the reading. */
  model: string;
  /**
   * The ones of the profile that was sent. The score needs them, and that
   * profile is not stored.
   */
  yearsOfExperience: number;
  reading: JobReading;
  score: number;
  level: MatchLevel;
  /** Of the rules that gave the score. */
  rulesVersion: number;
  /** Or when a stored reading was given to this opening, without a request. */
  analyzedAt: Date;
}
