import type { ProfileDescription } from '../application/use-cases/describe-profile.use-case.js';

export interface ProfileResponse extends Omit<ProfileDescription, 'loadedAt'> {
  /** ISO 8601, in UTC. */
  loadedAt: string | null;
}

export function toProfile(described: ProfileDescription): ProfileResponse {
  return {
    ...described,
    loadedAt: described.loadedAt?.toISOString() ?? null,
  };
}
