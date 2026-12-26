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
  return isInAcceptedCity(opening) || isRemoteWork(opening);
}

function isInAcceptedCity({ country, location }: OpeningPlace): boolean {
  const place = normalizeText(location);
  return ACCEPTED_CITIES.some(
    (accepted) =>
      accepted.country === country &&
      hasAny(place, [normalizeText(accepted.city)]),
  );
}
