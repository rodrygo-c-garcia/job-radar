import { normalizeText, splitSentences } from './normalize-text.js';
import {
  findNamedPlaces,
  type NamedPlace,
  spellOutCountries,
  withoutStreets,
} from './place-names.js';

export interface RemoteReach {
  title: string;
  description: string;
  /** City or place, as published. */
  location: string;
  /** ISO 3166-1 alpha-2 code, given by the source. */
  country: string;
}

/** `home`: it can be done from here. `away`: only from somewhere else. */
type Reach = 'home' | 'away';

// Every pattern reads normalized words, separated by one space.

/** What comes after them is where the candidate has to be. */
const CANDIDATE_PLACES = [
  /\b(?:must|should|needs? to|required to|ha(?:ve|s) to)(?: \w+){0,3} (?:reside|residing|live|living|based|located|residents?) /g,
  /\b(?:authorized|eligible|authorization|permitted) to work /g,
  /\b(?:candidates|applicants|candidat[oa]s|postulantes)(?: \w+){0,2} (?:in|from|de|en|desde) /g,
  /\b(?:residir|residencia|residentes?|radicar|radicad[oa]s?|vivir) en /g,
];
/** Right before a country, they say that it is the only one, or the place. */
const LIMIT_BEFORE =
  /(?:\b(?:only|solo|solamente|unicamente|exclusivamente)(?: (?:open|available|to|for|in|from|within|candidates|residents|of|para|en|desde|de|residentes|candidatos))*|\b(?:remote|remotely|remot[oa]|remotamente)(?: (?:in|from|within|en|desde))?)(?: (?:the|el|los|las))? $/;
/** Right after a country, they say that it is the only one. */
const LIMIT_AFTER =
  /^ (?:based )?(?:(?:candidates|applicants|residents|citizens) )?only\b/;
/** "US hours" or "US clients" is not where the candidate has to be. */
const NOT_A_PLACE =
  /^ (?:hours|time|timezones?|eastern|central|pacific|business|working|clients?|customers?|compan(?:y|ies)|market|teams?|holidays?)\b/;
const DENIAL = /\b(?:no|not|don t|doesn t|sin)(?: \w+){0,3} $/;
/** Enough for "in Bogotá, Colombia" but not for the rest of the sentence. */
const MAX_WORDS_TO_PLACE = 3;

/**
 * Whether a remote job can be done from these countries. The source gives the
 * country, but the text can be more exact: "LATAM", or "must reside in
 * Colombia". In doubt the country of the source decides.
 */
export function canBeDoneFrom(
  homeCountries: readonly string[],
  opening: RemoteReach,
): boolean {
  const { title, description, country } = opening;
  const location = withoutStreets(opening.location);
  const isHome = (place: NamedPlace) =>
    place.kind === 'region' ||
    (place.country !== null && homeCountries.includes(place.country));

  const places = placesOf(normalizeText(spellOutCountries(location)));
  if (places.some((place) => isHome(place) && place.country !== null)) {
    return true;
  }

  const limits = [location, title, description]
    .flatMap((text) => splitSentences(spellOutCountries(text)))
    .map((words) => limitOf(words.filter((w) => w !== ',').join(' '), isHome));
  if (limits.includes('home')) return true;
  if (limits.includes('away')) return false;

  if (places.some(isHome)) return true;
  if (places.some(({ kind }) => kind !== 'world')) return false;
  return places.length > 0 || homeCountries.includes(country);
}

/** Where a sentence says that the candidate has to be. Null without it. */
function limitOf(
  sentence: string,
  isHome: (place: NamedPlace) => boolean,
): Reach | null {
  const places = placesOf(sentence);
  if (places.length === 0) return null;
  const away = places.filter(
    (place) => !isHome(place) && place.kind !== 'world',
  );

  for (const pattern of CANDIDATE_PLACES) {
    for (const match of sentence.matchAll(pattern)) {
      if (DENIAL.test(sentence.slice(0, match.index))) continue;
      const start = match.index + match[0].length;
      if (places.some((place) => place.start >= start && isHome(place))) {
        return 'home';
      }
      if (away.some((place) => isNear(sentence, start, place))) return 'away';
    }
  }
  // "Remote - Mexico or Bolivia" is not a limit, and "LATAM (Mexico only)" is.
  const namesHome = places.some(isHome);
  const isLimited = away.some(({ start, end }) => {
    if (LIMIT_AFTER.test(sentence.slice(end))) return true;
    const before = LIMIT_BEFORE.exec(sentence.slice(0, start));
    return (
      before !== null &&
      !namesHome &&
      !DENIAL.test(sentence.slice(0, before.index))
    );
  });
  return isLimited ? 'away' : null;
}

function placesOf(text: string): NamedPlace[] {
  return findNamedPlaces(text).filter(
    ({ end }) => !NOT_A_PLACE.test(text.slice(end)),
  );
}

function isNear(sentence: string, from: number, { start }: NamedPlace) {
  if (start < from) return false;
  const between = sentence.slice(from, start).split(' ').filter(Boolean);
  return between.length <= MAX_WORDS_TO_PLACE;
}
