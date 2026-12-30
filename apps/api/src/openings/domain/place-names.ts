import { hasAny, normalizeText } from './normalize-text.js';

// Every name is in lower case and without accents, and matches as a whole.

/** A job for all of them can be done from Bolivia. */
const WIDE_REGIONS = [
  'latam',
  'latin america',
  'latinoamerica',
  'america latina',
  'south america',
  'sudamerica',
  'suramerica',
  'america del sur',
  'anywhere',
  'worldwide',
  'global',
  'americas',
  'cualquier lugar',
  'cualquier parte',
  'todo el mundo',
];
/** The countries of the region, by their codes. */
const LATAM_CODES = new Set(
  'AR BO BR CL CO CR CU DO EC GT HN MX NI PA PE PR PY SV UY VE'.split(' '),
);
/** The capitals of its departments. The accepted towns have their own list. */
const CITIES_OF_BOLIVIA = [
  'la paz',
  'el alto',
  'santa cruz',
  'cochabamba',
  'sucre',
  'tarija',
  'oruro',
  'potosi',
  'trinidad',
  'cobija',
];
/** They have no code, and Bolivia is not in them. */
const OTHER_REGIONS = [
  'north america',
  'norteamerica',
  'central america',
  'centroamerica',
  'europe',
  'europa',
  'emea',
  'apac',
  'asia',
  'africa',
];
/** The names that people use and the list of the system does not have. */
const OTHER_NAMES = {
  us: 'US',
  'u s': 'US',
  usa: 'US',
  'u s a': 'US',
  eeuu: 'US',
  'ee uu': 'US',
  uk: 'GB',
  'u k': 'GB',
  england: 'GB',
  inglaterra: 'GB',
};
/**
 * Not countries where someone looks for a remote developer, and their names in
 * Spanish are also a city or a word: "San Martín", "Reunión". Jersey is also a
 * library of Java.
 */
const AMBIGUOUS_CODES = ['BL', 'GD', 'JE', 'LC', 'MF', 'RE', 'SH'];

/** What a place can say without naming a city. */
const NO_CITY = new RegExp(
  `\\b(?:${[
    'bolivia',
    'plurinational state of',
    'estado plurinacional de',
    ...WIDE_REGIONS,
    'nivel nacional',
    'nacional',
    'todo el pais',
    'any city',
    'cualquier ciudad',
    'varias ciudades',
    'preferred',
    'remot[eoa]',
    'hybrid',
    'hibrid[oa]',
    'on ?site',
    'presencial',
    '100',
    'only',
    'solo',
    'a',
    'in',
    'en',
    'or',
    'and',
    'o',
    'y',
  ].join('|')})\\b`,
  'g',
);

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const COUNTRIES = countryNames();
const SPANISH_NAMES = new Intl.DisplayNames(['es'], { type: 'region' });

/** Between the names of a place. "US-based" and "US/Eastern" are one word. */
const SEPARATORS = /[,;|()–—]|\s[-/]\s|\s(?:y|o|and|or)\s/i;
/**
 * Between two places. A comma, a dash or a bracket can also be inside one, as
 * in "Santa Cruz, Chile". The bar of "C/ España" is of a street.
 */
const PLACE_SEPARATORS = /(?<!\bC)\/|[;|]|\s(?:y|o|and|or)\s/i;
/** "US or EU time zones" is when the job is done, and not where. */
const HOURS = [
  'hours',
  'time',
  'time zone',
  'time zones',
  'timezone',
  'timezones',
];
/** Around a country they leave it as the place: "Remote in the US only". */
const FILLERS =
  /\b(?:remot[oae]|remotely|only|solo|solamente|in|en|from|desde|the|los)\b/g;

/** ISO 3166-1 alpha-2 codes of the countries that a text gives as a place. */
export function findCountries(text: string): string[] {
  return partsOf(text).flatMap((part) => COUNTRIES.get(part) ?? []);
}

/** The same, without a country that says only when the job is done. */
export function findPlaceCountries(text: string): string[] {
  return hasAny(normalizeText(text), HOURS) ? [] : findCountries(text);
}

/** Whether a text has the name of a country, also inside another name. */
export function namesCountry(text: string, code: string): boolean {
  const names = [...COUNTRIES].flatMap(([name, one]) =>
    one === code ? name : [],
  );
  return hasAny(normalizeText(text), names);
}

/** "Perú" for PE. A code without a name stays as it is. */
export function countryInSpanish(code: string): string {
  return SPANISH_NAMES.of(code) ?? code;
}

/** Whether a text gives as a place a country or a region without Bolivia. */
export function namesOtherPlace(text: string): boolean {
  if (hasAny(normalizeText(text), HOURS)) return false;
  return (
    namesOtherCountry(text) ||
    partsOf(text).some((part) => OTHER_REGIONS.includes(part))
  );
}

/**
 * Whether a text names Bolivia, a city of it, its region or the world. The city
 * of another country with the same name is not of Bolivia.
 */
export function namesHome(text: string): boolean {
  return (
    namesBoliviaOrWider(text) ||
    hasAny(normalizeText(withoutOtherCountries(text)), CITIES_OF_BOLIVIA)
  );
}

/**
 * A place without the ones that are in another country, because the names of
 * the cities repeat: nothing is left of "Santa Cruz, Chile", and only the first
 * one of "La Paz / Santiago, Chile". The rest stays as it is.
 */
export function withoutOtherCountries(place: string): string {
  // First in the whole: "US/Canada" is not a country, and its halves are.
  if (!namesOtherCountry(place)) return place;
  return place
    .split(PLACE_SEPARATORS)
    .filter((one) => !namesOtherCountry(one) || namesBoliviaOrWider(one))
    .join(' / ');
}

function namesOtherCountry(text: string): boolean {
  return findPlaceCountries(text).some((code) => code !== 'BO');
}

function namesBoliviaOrWider(text: string): boolean {
  return hasAny(normalizeText(text), ['bolivia']) || namesWideRegion(text);
}

export function isInLatam(code: string): boolean {
  return LATAM_CODES.has(code);
}

/** Whether a text names all the region of Bolivia or the world. */
export function namesWideRegion(text: string): boolean {
  return hasAny(normalizeText(text), WIDE_REGIONS);
}

/**
 * Whether a place names no city, as "Bolivia", "Hybrid" or an empty one. An
 * unknown name can be a city, and another country is not home.
 */
export function namesNoCity(place: string): boolean {
  return normalizeText(place).replace(NO_CITY, '').trim() === '';
}

/** Whether a place is all the region of Bolivia or the world, as "LATAM". */
export function isWideRegion(place: string): boolean {
  return namesWideRegion(place) && findCountries(place).length === 0;
}

/**
 * A country counts only when it is a part by itself. In "calle México" or
 * "for US clients" it is not the place of the job.
 */
function partsOf(text: string): string[] {
  return text
    .split(SEPARATORS)
    .map((part) => normalizeText(normalizeText(part).replace(FILLERS, ' ')));
}

function countryNames(): Map<string, string> {
  const names = new Map(Object.entries(OTHER_NAMES));
  for (const language of ['en', 'es']) {
    const ofLanguage = new Intl.DisplayNames([language], {
      type: 'region',
      fallback: 'none',
    });
    for (const code of LETTERS.flatMap((a) => LETTERS.map((b) => a + b))) {
      // An old code has the name of the current one.
      const isCurrent = new Intl.Locale(`und-${code}`).region === code;
      const name = isCurrent && ofLanguage.of(code);
      if (name && !AMBIGUOUS_CODES.includes(code)) {
        names.set(normalizeText(name), code);
      }
    }
  }
  return names;
}
