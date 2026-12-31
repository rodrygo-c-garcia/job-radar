import { toNormalCase } from './normal-case';
import type { Opening, Workplace } from './opening';
import {
  countryName,
  HOME,
  isInLatam,
  namesInWords,
} from '../../shared/domain/countries';
import { toPlain } from '../../shared/domain/plain-text';

const REMOTE = 'Remoto';

/**
 * The values of `lugar` in the URL, with their names. The cities have the ones
 * of `acceptedCities`.
 */
export const PLACES = [
  { value: 'santa-cruz', name: 'Santa Cruz' },
  { value: 'cochabamba', name: 'Cochabamba' },
  { value: 'remoto', name: REMOTE },
] as const;

export type Place = (typeof PLACES)[number]['value'];

type WithPlace = Pick<
  Opening,
  'location' | 'remote' | 'acceptedPlace' | 'acceptedCities'
>;

interface Mode {
  name: string;
  /** In a plain text that says it already, in Spanish or in English. */
  said: RegExp;
}

const REMOTE_MODE: Mode = { name: REMOTE, said: /remot/ };

/** The values of `mode` that say something. The alerts have the same words. */
const MODES = new Map<string, Mode>([
  ['remote', REMOTE_MODE],
  ['hybrid', { name: 'Híbrido', said: /hibrid|hybrid/ }],
  ['on-site', { name: 'Presencial', said: /presencial|on[- ]?site/ }],
]);

/** Null is every place. */
export function readPlace(value: string | undefined): Place | null {
  return PLACES.find((place) => place.value === value)?.value ?? null;
}

export function isInPlace(opening: WithPlace, place: Place | null): boolean {
  if (place === null) return true;
  if (place === 'remoto') return isRemote(opening);
  return PLACES.some(
    ({ value, name }) =>
      value === place && opening.acceptedCities.includes(name),
  );
}

/**
 * `remote` is only what the source marks. The API also accepts a job out of his
 * cities when its text says that it is remote, and that is the only way for it
 * to be accepted.
 */
export function isRemote(opening: WithPlace): boolean {
  return (
    opening.remote ||
    (opening.acceptedPlace && opening.acceptedCities.length === 0)
  );
}

/** What the AI read in the posting wins over the mark of the site. */
export function isShownAsRemote(
  opening: WithPlace,
  workplace: Workplace | null,
): boolean {
  return modeOf(opening, workplace) === REMOTE_MODE;
}

/** How it is done. Null when nobody knows it. */
function modeOf(opening: WithPlace, workplace: Workplace | null): Mode | null {
  const known = workplace && MODES.get(workplace.mode);
  return known ?? (isRemote(opening) ? REMOTE_MODE : null);
}

export function placeText(
  opening: WithPlace,
  workplace: Workplace | null = null,
): string {
  const location = toNormalCase(opening.location.trim());
  const mode = modeOf(opening, workplace);
  if (!mode || mode.said.test(toPlain(location))) return location;
  return location ? `${location}, ${mode.name}` : mode.name;
}

type WithCountries = Pick<Opening, 'country' | 'countries' | 'region'>;

/** With more countries, a job for the region says only that. */
const MOST_NAMED = 2;

/**
 * The codes of the countries of a job that are worth naming, the main one
 * first. Empty for a job of all the region, or of too many of it: the API gives
 * the first one only the country of its company.
 */
export function countriesToName({
  country,
  countries,
  region,
}: WithCountries): string[] {
  const codes = [country, ...countries.filter((code) => code !== country)];
  const isWide =
    region === 'latam' && (codes.length === 1 || codes.length > MOST_NAMED);
  return isWide ? [] : codes;
}

/** The place of a job that is not only of Bolivia. */
export interface AbroadPlace {
  text: string;
  /** The part of the text that says where, to stand out. */
  name: string;
}

/** Whether a job is for all the region, by its site or by what the AI read. */
export function isForLatam(
  opening: WithCountries,
  workplace: Workplace | null,
): boolean {
  return opening.region === 'latam' || isRemoteInSeveral(opening, workplace);
}

/**
 * Whether the AI read that a job with a list of cities is remote. Its site does
 * not mark it, so the API does not say that it is for the region.
 */
function isRemoteInSeveral(
  { countries }: WithCountries,
  workplace: Workplace | null,
): boolean {
  return workplace?.mode === 'remote' && countries.filter(isInLatam).length > 1;
}

/**
 * "Chile, Remoto" or "Remoto LATAM". Null when nobody knows its country, and for
 * one of Bolivia, also when it is for all the region: only one with a list of
 * cities, which is remote, says it.
 */
export function abroadPlace(
  opening: WithPlace & WithCountries,
  workplace: Workplace | null = null,
): AbroadPlace | null {
  const isInSeveral = isRemoteInSeveral(opening, workplace);
  if (opening.country === HOME && !isInSeveral) return null;
  const codes = countriesToName(
    isInSeveral ? { ...opening, region: 'latam' } : opening,
  );
  const mode = modeOf(opening, workplace);
  if (codes.length === 0 && mode === REMOTE_MODE) {
    return { text: `${REMOTE} LATAM`, name: 'LATAM' };
  }
  const name =
    codes.length === 0
      ? 'LATAM'
      : namesInWords(
          codes.flatMap((code) => countryName(code) ?? []),
          'y',
        );
  if (!name) return null;
  return { text: mode ? `${name}, ${mode.name}` : name, name };
}
