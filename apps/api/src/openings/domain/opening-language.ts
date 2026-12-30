import { countriesOf, type JobReach } from './job-reach.js';
import { normalizeText } from './normalize-text.js';
import { findAcceptedCities } from './opening-place.js';

/** What says in which language a job is written. */
export interface OpeningText extends JobReach {
  description: string;
  /**
   * Only when its source needs jobs in Spanish: the language that the source
   * says, or `unknown`. Without it any language is good.
   */
  language?: 'es' | 'other' | 'unknown';
}

/**
 * The most common words of each language that are not in the other two, as
 * `normalizeText` writes them. A technology has no such words, or very few, so
 * their names do not turn a text in Spanish into one in English.
 */
const COMMON_WORDS = {
  es: wordSet(
    'el la los las lo un una del al y en con es su sus mas ' +
      'nuestro nuestra nuestros nuestras',
  ),
  en: wordSet(
    'the and of to with for in on at from is are be will have this that ' +
      'or you your we our',
  ),
  pt: wordSet(
    'os um uma em do dos das ao na nas pelo pela sao nao voce seu sua',
  ),
};

/** With fewer common words, a text does not tell its language. */
const MIN_WORDS = 3;

/**
 * Whether he wants a job in the language it is written in: Spanish, or any one
 * when its place is Bolivia. In doubt he does.
 */
export function isAcceptedLanguage(opening: OpeningText): boolean {
  return (
    opening.language === undefined ||
    isOfBolivia(opening) ||
    isInSpanish(opening)
  );
}

/** One that Bolivia shares with other countries is not of Bolivia. */
function isOfBolivia(opening: OpeningText): boolean {
  return (
    countriesOf(opening).every((country) => country === 'BO') ||
    findAcceptedCities(opening).length > 0
  );
}

/**
 * The text goes first, because a source can say the language of the application
 * and not the one of the posting. What it says is for a text that is too short.
 */
function isInSpanish({ title, description, language }: OpeningText): boolean {
  const words = normalizeText(`${title} ${description}`).split(' ');
  const count = (common: ReadonlySet<string>) =>
    words.filter((word) => common.has(word)).length;
  const spanish = count(COMMON_WORDS.es);
  const other = Math.max(count(COMMON_WORDS.en), count(COMMON_WORDS.pt));
  if (Math.max(spanish, other) < MIN_WORDS) return language !== 'other';
  return spanish >= other;
}

function wordSet(words: string): ReadonlySet<string> {
  return new Set(words.split(' '));
}
