import type { ProfileSources } from '../../domain/candidate-profile.js';

export const PROFILE_READER = Symbol('PROFILE_READER');

/** Reads the private files of the candidate. */
export interface ProfileReader {
  /**
   * Null when there are none. Rejects when only some are there or one has a
   * wrong shape, and the error never has a value of the files.
   */
  read(): Promise<ProfileSources | null>;
}
