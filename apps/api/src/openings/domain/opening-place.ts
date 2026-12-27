import { hasAny, normalizeText } from './normalize-text.js';
import { isForAnotherCountry } from './remote-reach.js';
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
      'Charagua',
      'Comarapa',
      'Pailón',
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

/** In these departments, the name of a town is another place or a word. */
const OTHER_DEPARTMENTS: Partial<Record<string, readonly string[]>> = {
  Vinto: ['oruro'],
  Mineros: ['oruro', 'potosi'],
};

/** "C/ Santa Cruz" and "Av. Warnes" can be in any city. */
const STREET = new RegExp(
  '\\b(?:calle|avenida|avda|av|pasaje|plaza|plazuela|edificio|edif) (?:ignacio )?' +
    `(?:${ACCEPTED_CITIES.flatMap(({ city, towns }) => [city, ...towns])
      .map(normalizeText)
      .join('|')})\\b`,
  'g',
);

/**
 * Whether the opening is in an accepted city, whatever its way of working, or is
 * remote and not only for another country. In doubt it passes: the description
 * never takes a job away.
 */
export function isAcceptedPlace(opening: OpeningPlace): boolean {
  return (
    findAcceptedCities(opening).length > 0 ||
    (isRemoteWork(opening) && !isForAnotherCountry(opening))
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
  const place = normalizeText(
    // Only with its bar: "Of. C, Santa Cruz" is not a street.
    normalizeText(location.replace(/\bC\//gi, 'calle ')).replace(STREET, ' '),
  );
  const isNamed = (name: string) => hasAny(place, [normalizeText(name)]);
  return ACCEPTED_CITIES.filter((one) => one.country === country).flatMap(
    ({ city, fullName, towns }) => {
      const found = towns.filter(
        (town) =>
          isNamed(town) && !hasAny(place, OTHER_DEPARTMENTS[town] ?? []),
      );
      const cityName = found.length > 0 ? fullName : city;
      return cityName !== undefined && isNamed(cityName)
        ? [city, ...found]
        : found;
    },
  );
}
