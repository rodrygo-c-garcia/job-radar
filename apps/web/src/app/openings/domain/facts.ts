import { closingOf, postedText } from './dates';
import type { Opening } from './opening';
import { isRemote, placeText } from './place';

export type FactPart = 'company' | 'place' | 'posted' | 'closing';

export interface Fact {
  /** What tells one from another without reading it. */
  kind: FactPart | 'remote';
  text: string;
  /** It closes in a few days. */
  isUrgent: boolean;
}

/** Who, where and when, each one apart. Without the ones that are not said. */
export function factsOf(
  opening: Opening,
  parts: readonly FactPart[],
  now: Date,
): Fact[] {
  return parts
    .map((part) => factOf(opening, part, now))
    .filter(({ text }) => text !== '');
}

function factOf(opening: Opening, part: FactPart, now: Date): Fact {
  switch (part) {
    case 'company':
      return { kind: part, text: opening.company.trim(), isUrgent: false };
    case 'place':
      return {
        kind: isRemote(opening) ? 'remote' : 'place',
        text: placeText(opening),
        isUrgent: false,
      };
    case 'posted':
      return {
        kind: part,
        text: postedText(opening.postedAt, now),
        isUrgent: false,
      };
    case 'closing':
      return { kind: part, ...closingOf(opening, now) };
  }
}
