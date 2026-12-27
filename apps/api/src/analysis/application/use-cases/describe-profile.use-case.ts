import type { CandidateProfile } from '../../domain/candidate-profile.js';
import { MINIMUM_ALERT_SCORE } from '../../domain/match-score.js';
import type { CurrentProfile } from './get-candidate-profile.use-case.js';

/** The profile that the app works with until it stops. */
export interface LoadedProfile extends CurrentProfile {
  /** When its files were read, which is when the app started. */
  loadedAt: Date;
}

export interface ProfileDescription {
  /** These three are null without a usable profile. */
  version: string | null;
  loadedAt: Date | null;
  /** What is sent to the AI, and nothing else of the private files. */
  profile: CandidateProfile | null;
  /**
   * The address of each case, by its id. They are apart because the AI never
   * gets them.
   */
  caseUrls: Record<string, string>;
  /**
   * How to call the candidate, or null. It is a setting and not a part of the
   * profile, so it is never sent to the AI.
   */
  displayName: string | null;
  analysis: { isOn: boolean; model: string };
  /** The lowest score that sends an alert. */
  minimumAlertScore: number;
}

/** What the candidate can see of his profile and of how it is used. */
export class DescribeProfileUseCase {
  constructor(
    private readonly loaded: LoadedProfile | null,
    private readonly analysis: { isOn: boolean; model: string },
    /** Empty when it is not set. */
    private readonly displayName: string,
  ) {}

  execute(): ProfileDescription {
    const { loaded, analysis, displayName } = this;
    return {
      version: loaded?.version ?? null,
      loadedAt: loaded?.loadedAt ?? null,
      profile: loaded?.profile ?? null,
      caseUrls: Object.fromEntries(loaded?.caseUrls ?? []),
      displayName: displayName || null,
      analysis,
      minimumAlertScore: MINIMUM_ALERT_SCORE,
    };
  }
}
