import { hasAny, normalizeText } from './normalize-text.js';
import { isRemoteWork, type RemoteWorkText } from './remote-work.js';

export interface OpeningPlace extends RemoteWorkText {
  /** ISO 3166-1 alpha-2 code. */
  country: string;
}

/** The only list of places. A city needs its country: names repeat abroad. */
const ACCEPTED_CITIES = [
  { country: 'BO', city: 'Santa Cruz' },
  { country: 'BO', city: 'Cochabamba' },
];

/** Whether the opening is in an accepted city or can be done remotely. */
export function isAcceptedPlace(opening: OpeningPlace): boolean {
  return findAcceptedCities(opening).length > 0 || isRemoteWork(opening);
}

/** The accepted cities that the place names, always in the same order. */
export function findAcceptedCities({
  country,
  location,
}: Pick<OpeningPlace, 'country' | 'location'>): string[] {
  const place = normalizeText(location);
  return ACCEPTED_CITIES.filter(
    (accepted) =>
      accepted.country === country &&
      hasAny(place, [normalizeText(accepted.city)]),
  ).map(({ city }) => city);
}
