import { toNormalCase } from './normal-case';
import type { Opening, Workplace } from './opening';
import { toPlain } from '../../shared/domain/plain-text';

const REMOTE = 'Remoto';

/** The values of `lugar` in the URL, with their names. */
export const PLACES = [
  { value: 'santa-cruz', name: 'Santa Cruz' },
  { value: 'cochabamba', name: 'Cochabamba' },
  { value: 'remoto', name: REMOTE },
] as const;

export type Place = (typeof PLACES)[number]['value'];

type WithPlace = Pick<Opening, 'location' | 'remote' | 'acceptedPlace'>;

/** The values of `mode` that say something. */
const MODES = new Map([
  ['remote', REMOTE],
  ['hybrid', 'Híbrido'],
  ['on-site', 'Presencial'],
]);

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

/** What the AI read in the posting wins over the mark of the site. */
export function isShownAsRemote(
  opening: WithPlace,
  workplace: Workplace | null,
): boolean {
  return modeOf(opening, workplace) === REMOTE;
}

/** How it is done, in words. Null when nobody knows it. */
function modeOf(
  opening: WithPlace,
  workplace: Workplace | null,
): string | null {
  const known = workplace && MODES.get(workplace.mode);
  return known ?? (isRemote(opening) ? REMOTE : null);
}

export function placeText(
  opening: WithPlace,
  workplace: Workplace | null = null,
): string {
  const location = toNormalCase(opening.location.trim());
  const mode = modeOf(opening, workplace);
  if (!mode || toPlain(location).includes(toPlain(mode))) return location;
  return location ? `${location}, ${mode}` : mode;
}

function namesCity(location: string, city: Exclude<Place, 'remoto'>): boolean {
  return toPlain(location).includes(city.replace('-', ' '));
}
