import { toNormalCase } from './normal-case';
import type { Opening } from './opening';
import { toPlain } from '../../shared/domain/plain-text';

/** The values of `lugar` in the URL, with their names. */
export const PLACES = [
  { value: 'santa-cruz', name: 'Santa Cruz' },
  { value: 'cochabamba', name: 'Cochabamba' },
  { value: 'remoto', name: 'Remoto' },
] as const;

export type Place = (typeof PLACES)[number]['value'];

type WithPlace = Pick<Opening, 'location' | 'remote' | 'acceptedPlace'>;

/** Null is every place. */
export function readPlace(value: string | undefined): Place | null {
  return PLACES.find((place) => place.value === value)?.value ?? null;
}

export function isInPlace(opening: WithPlace, place: Place | null): boolean {
  if (place === null) return true;
  if (place === 'remoto') return isRemote(opening);
  return namesCity(opening.location, place);
}

/**
 * `remote` is only what the source marks. The API also accepts a job of another
 * city when its text says that it is remote, and that is the only way for it to
 * be accepted.
 */
export function isRemote(opening: WithPlace): boolean {
  if (opening.remote) return true;
  const isInCity = PLACES.some(
    ({ value }) => value !== 'remoto' && namesCity(opening.location, value),
  );
  return opening.acceptedPlace && !isInCity;
}

export function placeText(opening: WithPlace): string {
  const location = toNormalCase(opening.location.trim());
  if (!isRemote(opening) || toPlain(location).includes('remoto'))
    return location;
  return location ? `${location}, Remoto` : 'Remoto';
}

/** The company and the place, for the line under a title. */
export function whereText(opening: WithPlace & { company: string }): string {
  return [opening.company, placeText(opening)].filter(Boolean).join(', ');
}

function namesCity(location: string, city: Exclude<Place, 'remoto'>): boolean {
  return toPlain(location).includes(city.replace('-', ' '));
}
