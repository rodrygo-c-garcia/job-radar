import { hasAny, normalizeText, removePhrases } from './normalize-text.js';
import { findCountries } from './place-names.js';
import { canBeDoneFrom } from './remote-reach.js';
import { isRemoteWork, type RemoteWorkText } from './remote-work.js';

export interface OpeningPlace extends RemoteWorkText {
  /** ISO 3166-1 alpha-2 code. */
  country: string;
}

interface AcceptedCity {
  /** ISO 3166-1 alpha-2 code. A city needs it: names repeat abroad. */
  country: string;
  /** Also the name of its department, which is accepted whole. */
  city: string;
  /** Its name when it cannot be the department. */
  fullName?: string;
  /** The other cities of its department, or around it, where he can work. */
  towns: readonly string[];
}

/** The only list of places. Here a job can be on site, hybrid or remote. */
const ACCEPTED_CITIES: readonly AcceptedCity[] = [
  {
    country: 'BO',
    city: 'Santa Cruz',
    fullName: 'Santa Cruz de la Sierra',
    towns: [
      'Montero',
      'Warnes',
      'La Guardia',
      'Cotoca',
      'El Torno',
      'Porongo',
      'Portachuelo',
      'Mineros',
      'Camiri',
      'Yapacaní',
      'San Julián',
      'San Ignacio de Velasco',
      'San José de Chiquitos',
      'Ascensión de Guarayos',
      'Puerto Suárez',
      'Puerto Quijarro',
      'Roboré',
      'Vallegrande',
      'Samaipata',
      'Satélite Norte',
    ],
  },
  {
    country: 'BO',
    city: 'Cochabamba',
    towns: ['Quillacollo', 'Sacaba', 'Tiquipaya', 'Colcapirhua', 'Vinto'],
  },
];

/** Their names are inside the ones of other places. */
const OTHER_PLACES = [
  'santa cruz de tenerife',
  'santa cruz de la palma',
  'santa cruz do sul',
];
/** "Calle Santa Cruz" can be in any city. */
const STREET =
  /\b(?:calle|avenida|av|pasaje|plaza|edificio|zona|barrio) (?:santa cruz|cochabamba)\b/g;
/** There is another Vinto next to the city of Oruro. */
const OTHER_VINTO = 'oruro';
/** Between the names of a place, as in "Warnes, Santa Cruz" or "Montero y La Paz". */
const SEPARATORS = /[,;/|()\-–—]|\s(?:y|o|and|or)\s/i;

/** A remote job has to be possible from one of them. */
const HOME_COUNTRIES = [
  ...new Set(ACCEPTED_CITIES.map(({ country }) => country)),
];

/**
 * Whether the opening is in an accepted city, whatever its way of working, or is
 * fully remote and can be done from the country of one.
 */
export function isAcceptedPlace(opening: OpeningPlace): boolean {
  return (
    findAcceptedCities(opening).length > 0 ||
    (isRemoteWork(opening) && canBeDoneFrom(HOME_COUNTRIES, opening))
  );
}

/**
 * The accepted cities that the place names, always in the same order. Next to a
 * town, "Santa Cruz" is its department: "Warnes, Santa Cruz" is only Warnes.
 */
export function findAcceptedCities({
  country,
  location,
}: Pick<OpeningPlace, 'country' | 'location'>): string[] {
  const named = findCountries(location);
  if (named.length > 0 && !named.includes(country)) return [];

  const place = removePhrases(
    normalizeText(location).replace(STREET, ' '),
    OTHER_PLACES,
  );
  // The name of a town is also a surname or a word, so it has to be alone.
  const parts = location.split(SEPARATORS).map(normalizeText);
  return ACCEPTED_CITIES.filter((one) => one.country === country).flatMap(
    ({ city, fullName, towns }) => {
      const found = towns.filter((town) => {
        const name = normalizeText(town);
        if (name === 'vinto' && hasAny(place, [OTHER_VINTO])) return false;
        return parts.includes(name);
      });
      const cityName = found.length > 0 ? fullName : city;
      const hasCity =
        cityName !== undefined && hasAny(place, [normalizeText(cityName)]);
      return hasCity ? [city, ...found] : found;
    },
  );
}
