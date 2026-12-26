import { normalizeText } from './normalize-text.js';

/** A country, or a part of the world, that a text names. */
export interface NamedPlace {
  /**
   * `region`: the one of Bolivia. `world`: no limit, unless the text also names
   * a country. `other-region`: a part of the world without Bolivia.
   */
  kind: 'country' | 'region' | 'world' | 'other-region';
  /** ISO 3166-1 alpha-2 code. Null when it is not a country. */
  country: string | null;
  /** Where its name starts and ends in the normalized text. */
  start: number;
  end: number;
}

type PlaceName = Pick<NamedPlace, 'kind' | 'country'>;

// Every name is in lower case and without accents, and matches as a whole.

const REGIONS = [
  'latam',
  'latin america',
  'latinoamerica',
  'america latina',
  'south america',
  'sudamerica',
  'suramerica',
  'america del sur',
];
const WORLD = [
  'anywhere',
  'worldwide',
  'global',
  'americas',
  'cualquier lugar',
  'cualquier parte',
  'todo el mundo',
];
const OTHER_REGIONS = [
  'north america',
  'norteamerica',
  'america del norte',
  'central america',
  'centroamerica',
  'europe',
  'europa',
  'european union',
  'union europea',
  'emea',
  'apac',
  'asia',
  'africa',
  'oceania',
];
/** The names that people use and the list of the system does not have. */
const OTHER_NAMES = {
  'great britain': 'GB',
  england: 'GB',
  inglaterra: 'GB',
  'gran bretana': 'GB',
  holanda: 'NL',
  turkey: 'TR',
  'hong kong': 'HK',
};
/**
 * Not countries where someone looks for a remote developer, and their names in
 * Spanish are also a street, a city or a word: "San Martín", "Reunión".
 */
const AMBIGUOUS_CODES = ['BL', 'GD', 'LC', 'MF', 'RE', 'SH'];

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const NAMES = placeNames();
const ANY_NAME = new RegExp(
  `(?<![^ ])(?:${[...NAMES.keys()]
    .sort((a, b) => b.length - a.length)
    .join('|')})(?![^ ])`,
  'g',
);

/**
 * As the text of a site, with the abbreviations of some countries spelled out.
 * Before the text loses its case and its points: "us" is also a word, and "$us"
 * is a currency.
 */
export function spellOutCountries(text: string): string {
  return text
    .replace(/(?<![$\w])U\.\s?S\.(?:\s?A\.)?/g, ' United States ')
    .replace(/(?<![$\w])USA?(?!\w|\s?[$\d])/g, ' United States ')
    .replace(/(?<!\w)EE\.?\s?UU(?:\.|(?!\w))/g, ' Estados Unidos ')
    .replace(/(?<!\w)(?:UK(?!\w)|U\.\s?K\.)/g, ' United Kingdom ');
}

/** The places that a normalized text names, in its order. */
export function findNamedPlaces(normalized: string): NamedPlace[] {
  return [...normalized.matchAll(ANY_NAME)].flatMap((match) => {
    const [name] = match;
    const place = NAMES.get(name);
    if (!place) return [];
    return { ...place, start: match.index, end: match.index + name.length };
  });
}

/** From the kind of street to the end of that part of the address. */
const STREET_PART =
  /\b(?:calle|avenida|av|pasaje|plaza|edificio|zona(?! (?:horaria|latam|latino))|barrio)\b[^,;/|()–—-]*/gi;

/** "Calle Jordán" and "Av. Brasil" are streets, and not countries. */
export function withoutStreets(place: string): string {
  return place.replace(STREET_PART, ' ');
}

/** ISO 3166-1 alpha-2 codes of the countries that a place names. */
export function findCountries(place: string): string[] {
  return namedIn(withoutStreets(place)).flatMap(({ country }) => country ?? []);
}

/** Whether a place is all the region of Bolivia or the world, as "LATAM". */
export function isWideRegion(place: string): boolean {
  const places = namedIn(place);
  return (
    places.length > 0 &&
    places.every(({ kind }) => kind === 'region' || kind === 'world')
  );
}

function namedIn(place: string): NamedPlace[] {
  return findNamedPlaces(normalizeText(spellOutCountries(place)));
}

function placeNames(): Map<string, PlaceName> {
  const names = new Map<string, PlaceName>();
  for (const language of ['en', 'es']) {
    const countryNames = new Intl.DisplayNames([language], {
      type: 'region',
      fallback: 'none',
    });
    for (const code of LETTERS.flatMap((a) => LETTERS.map((b) => a + b))) {
      // An old code has the name of the current one.
      const isCurrent = new Intl.Locale(`und-${code}`).region === code;
      const name = isCurrent && countryNames.of(code);
      if (name && !AMBIGUOUS_CODES.includes(code)) {
        names.set(normalizeText(name), { kind: 'country', country: code });
      }
    }
  }
  for (const [name, country] of Object.entries(OTHER_NAMES)) {
    names.set(name, { kind: 'country', country });
  }
  const add = (kind: NamedPlace['kind'], list: readonly string[]) => {
    for (const name of list) names.set(name, { kind, country: null });
  };
  add('region', REGIONS);
  add('world', WORLD);
  add('other-region', OTHER_REGIONS);
  return names;
}
