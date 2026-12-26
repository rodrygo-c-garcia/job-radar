import { createHash } from 'node:crypto';
import {
  buildCandidateProfile,
  serializeProfile,
  type BuiltProfile,
} from '../../domain/candidate-profile.js';
import type { ProfileReader } from '../ports/profile-reader.port.js';

export interface CurrentProfile extends BuiltProfile {
  /** SHA-256 of `serializeProfile(profile)`, which is what is sent. */
  version: string;
}

/** The profile as the files are now, or null when there are none. */
export class GetCandidateProfileUseCase {
  constructor(private readonly reader: ProfileReader) {}

  async execute(): Promise<CurrentProfile | null> {
    const sources = await this.reader.read();
    if (!sources) return null;
    const built = buildCandidateProfile(sources);
    const version = createHash('sha256')
      .update(serializeProfile(built.profile))
      .digest('hex');
    return { ...built, version };
  }
}
