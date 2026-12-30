import { ageText, closingOf, foundText, isRecent, postedText } from './dates';
import type { Opening, Workplace } from './opening';
import { abroadPlace, isShownAsRemote, placeText } from './place';

/** `age` is `posted` without its exact date. */
export type FactPart =
  'company' | 'place' | 'age' | 'posted' | 'found' | 'closing';

export interface Fact {
  /** What tells one from another without reading it. */
  kind: Exclude<FactPart, 'age'> | 'remote';
  text: string;
  /** It closes in a few days. */
  isUrgent: boolean;
  /** The part of the text that says that it is not of Bolivia. */
  abroad?: string;
  /** A word that stands out after the text. */
  tag?: string;
}

/** Who, where and when, each one apart. Without the ones that are not said. */
export function factsOf(
  opening: Opening,
  parts: readonly FactPart[],
  now: Date,
  workplace: Workplace | null = null,
): Fact[] {
  return parts
    .map((part) => factOf(opening, part, now, workplace))
    .filter(({ text }) => text !== '');
}

function factOf(
  opening: Opening,
  part: FactPart,
  now: Date,
  workplace: Workplace | null,
): Fact {
  switch (part) {
    case 'company':
      return { kind: part, text: opening.company.trim(), isUrgent: false };
    case 'place': {
      const abroad = abroadPlace(opening, workplace);
      const fact: Fact = {
        kind: isShownAsRemote(opening, workplace) ? 'remote' : 'place',
        text: abroad?.text ?? placeText(opening, workplace),
        isUrgent: false,
      };
      return abroad ? { ...fact, abroad: abroad.name } : fact;
    }
    case 'age':
      return postedFact(opening, ageText(opening, now), now);
    case 'posted':
      return postedFact(opening, postedText(opening, now), now);
    case 'found':
      return { kind: part, text: foundText(opening, now), isUrgent: false };
    case 'closing':
      return { kind: part, ...closingOf(opening, now) };
  }
}

function postedFact(opening: Opening, text: string, now: Date): Fact {
  const fact: Fact = { kind: 'posted', text, isUrgent: false };
  return isRecent(opening, now) ? { ...fact, tag: 'Reciente' } : fact;
}
