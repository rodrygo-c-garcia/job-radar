import { toNormalCase } from './normal-case';
import type { Opening, Workplace } from './opening';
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
