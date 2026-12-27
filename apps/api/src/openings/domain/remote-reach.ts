import { namesHome, namesOtherPlace } from './place-names.js';

export interface RemoteReach {
  title: string;
  /** City or place, as published. */
  location: string;
}

/**
 * Whether the place or the title of a remote job say by themselves that it is
 * for another country. The rest passes: only who reads the whole posting can
 * tell, and losing a good job is worse than one too many.
 */
export function isForAnotherCountry({ title, location }: RemoteReach): boolean {
  const labels = [location, title];
  return labels.some(namesOtherPlace) && !labels.some(namesHome);
}
