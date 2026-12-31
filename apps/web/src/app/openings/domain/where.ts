import {
  BOLIVIA,
  countryName,
  HOME,
  OTHERS,
} from '../../shared/domain/countries';
import type { Opening, Workplace } from './opening';
import { isForLatam, isInPlace, type Place, PLACES, readPlace } from './place';

/** The answer to "¿Dónde?", as `pais` and `lugar` have it in the URL. */
export interface Where {
  /**
   * `bo`, `otros` for any other one, `latam` for all the region, or the code of
   * another country in lower case. Null is any.
   */
  country: string | null;
  /** Null is every place. Only of Bolivia, except `remoto` without a country. */
  place: Place | null;
}

export const ANYWHERE: Where = { country: null, place: null };

export const LATAM = 'latam';

export interface AskedWhere {
  where: Where;
  /** Whether the URL has a place that does not go with its country. */
  isWrong: boolean;
  /** That place, when it is a city. */
  city: Place | null;
}

/** What the URL asks for. What is not known is as if it was not there. */
export function readWhere(
  pais: string | undefined,
  lugar: string | undefined,
): AskedWhere {
  const country = readCountry(pais);
  const place = readPlace(lugar);
  if (country !== null && country !== BOLIVIA) {
    return {
      where: { country, place: null },
      isWrong: place !== null,
      city: isCity(place) ? place : null,
    };
  }
  // A link of before has the city without its country.
  const where = { country: isCity(place) ? BOLIVIA : country, place };
  return { where, isWrong: false, city: null };
}

function readCountry(value: string | undefined): string | null {
  // One that is twice in the URL is a list.
  const code = String(value ?? '').toLowerCase();
  const isKnown =
    code === OTHERS || code === LATAM || countryName(code) !== null;
  return isKnown ? code : null;
}

function isCity(place: Place | null): boolean {
  return place !== null && place !== 'remoto';
}

export function isInWhere(
  opening: Opening,
  { country, place }: Where,
  workplace: Workplace | null = null,
): boolean {
  return isInCountry(opening, country, workplace) && isInPlace(opening, place);
}

/** A job for all the region is also of its main country. */
function isInCountry(
  opening: Opening,
  country: string | null,
  workplace: Workplace | null,
): boolean {
  switch (country) {
    case null:
      return true;
    case BOLIVIA:
      return opening.country === HOME;
    case OTHERS:
      return opening.country !== HOME;
    case LATAM:
      return isForLatam(opening, workplace);
    default:
      return opening.countries.includes(country.toUpperCase());
  }
}

/** What is chosen, when the list of options is closed. */
export function whereName({ country, place }: Where): string {
  if (isCity(place)) return placeName(place);
  switch (country) {
    case null:
      return place ? 'Todo lo remoto' : 'Cualquier lugar';
    case BOLIVIA:
      return place ? 'Bolivia, remoto' : 'Toda Bolivia';
    case OTHERS:
      return 'Otros países, remoto';
    case LATAM:
      return 'Remoto LATAM';
    default:
      return `${countryName(country)}, remoto`;
  }
}

/** To go after "vacantes", as in "de Chile". Empty for every place. */
export function whereWords({ country, place }: Where): string {
  if (isCity(place)) return `en ${placeName(place)}`;
  return [
    country && (country === LATAM ? 'para toda LATAM' : ofCountry(country)),
    place && 'para hacer remoto',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Why the city of the URL is not there any more. */
export function wrongCityText(city: Place, { country }: Where): string {
  return `${placeName(city)} es de Bolivia, así que te mostramos lo ${ofCountry(country ?? '')}.`;
}

function ofCountry(country: string): string {
  if (country === LATAM) return 'de LATAM';
  return `de ${country === OTHERS ? 'otros países' : countryName(country)}`;
}

export function placeName(place: Place | null): string {
  return PLACES.find(({ value }) => value === place)?.name ?? '';
}

/** What tells one from another. */
export function whereKey({ country, place }: Where): string {
  return `${country ?? ''}/${place ?? ''}`;
}
