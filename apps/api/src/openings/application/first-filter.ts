import { isAcceptedPlace } from '../domain/opening-place.js';
import { mayBeSoftware } from '../domain/opening-topic.js';

/** What a list of a source tells about an opening before it is read. */
export interface ListedTitle {
  /** Words of the title. They can come mixed with others, as the company. */
  title: string;
  location: string;
  /** ISO 3166-1 alpha-2 code. */
  country: string;
  remote: boolean;
}

export type FirstFilterResult = 'pass' | 'other-topic' | 'other-place';

/**
 * Whether an opening is worth reading. It is wide: the rules that decide need
 * the whole opening, so it only leaves out what they would never accept.
 */
export function applyFirstFilter(listed: ListedTitle): FirstFilterResult {
  if (!isAcceptedPlace({ ...listed, description: '' })) return 'other-place';
  return mayBeSoftware(listed.title) ? 'pass' : 'other-topic';
}
