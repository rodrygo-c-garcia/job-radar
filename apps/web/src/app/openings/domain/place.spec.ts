import { describe, expect, it } from 'vitest';
import { abroad, anOpening, forLatam } from '../../../testing/openings';
import {
  abroadPlace,
  isInPlace,
  isRemote,
  placeText,
  PLACES,
  readPlace,
} from './place';
import type { Opening } from './opening';

/** As the API gives it, with the main cities that it belongs to. */
const at = (
  location: string,
  acceptedCities: string[],
  remote = false,
  acceptedPlace = true,
) => ({ location, acceptedCities, remote, acceptedPlace });

const SANTA_CRUZ = ['Santa Cruz'];
const COCHABAMBA = ['Cochabamba'];

describe('readPlace', () => {
  it.each(['santa-cruz', 'cochabamba', 'remoto'])('knows "%s"', (value) => {
    expect(readPlace(value)).toBe(value);
  });

  it.each([undefined, '', 'la-paz'])('takes %s as every place', (value) => {
    expect(readPlace(value)).toBeNull();
  });
});

describe('isInPlace', () => {
  it('lets everything pass without a place', () => {
    expect(isInPlace(at('LA PAZ', [], false, false), null)).toBe(true);
  });

  const placesOf = (opening: ReturnType<typeof at>) =>
    PLACES.map(({ value }) => value).filter((place) =>
      isInPlace(opening, place),
    );

  it.each([
    [at('SANTA CRUZ DE LA SIERRA', SANTA_CRUZ), ['santa-cruz']],
    [at('Cóchabamba, Bolivia', COCHABAMBA), ['cochabamba']],
    // Its towns are the city too, and not remote.
    [at('Montero', SANTA_CRUZ), ['santa-cruz']],
    [at('Quillacollo', COCHABAMBA), ['cochabamba']],
    [
      at('Santa Cruz / Cochabamba', ['Santa Cruz', 'Cochabamba']),
      ['santa-cruz', 'cochabamba'],
    ],
    // A remote one is in both.
    [at('Santa Cruz', SANTA_CRUZ, true), ['santa-cruz', 'remoto']],
    [at('Montero', SANTA_CRUZ, true), ['santa-cruz', 'remoto']],
    // Accepted in none of his cities, so it is remote.
    [at('LA PAZ', []), ['remoto']],
    [at('La Paz, Edif. Santa Cruz', []), ['remoto']],
    [at('LA PAZ', [], false, false), []],
  ])('%j is only in %j', (opening, places) => {
    expect(placesOf(opening)).toEqual(places);
  });
});

describe('isRemote', () => {
  it('knows that another accepted place is accepted for being remote', () => {
    expect(isRemote(at('LA PAZ', []))).toBe(true);
    expect(isRemote(at('LA PAZ', [], false, false))).toBe(false);
  });
});

describe('placeText', () => {
  it.each([
    [at('SANTA CRUZ DE LA SIERRA', SANTA_CRUZ), 'Santa Cruz de la Sierra'],
    [at('MONTERO', SANTA_CRUZ), 'Montero'],
    [at('Montero', SANTA_CRUZ, true), 'Montero, Remoto'],
    [at('Cochabamba', COCHABAMBA, true), 'Cochabamba, Remoto'],
    [at('Remoto', [], true), 'Remoto'],
    [at('', [], true), 'Remoto'],
    [at('', [], false, false), ''],
  ])('%j reads "%s"', (opening, text) => {
    expect(placeText(opening)).toBe(text);
  });

  it.each([
    [at('SANTA CRUZ', SANTA_CRUZ), 'hybrid', 'Santa Cruz, Híbrido'],
    [at('Cochabamba', COCHABAMBA), 'on-site', 'Cochabamba, Presencial'],
    [at('Santa Cruz', SANTA_CRUZ), 'remote', 'Santa Cruz, Remoto'],
    [at('Montero', SANTA_CRUZ), 'on-site', 'Montero, Presencial'],
    // What the AI read wins over the mark of the site.
    [at('LA PAZ', [], true), 'hybrid', 'La Paz, Híbrido'],
    [at('La Paz (Híbrido)', [], true), 'hybrid', 'La Paz (Híbrido)'],
    [at('', [], true), 'on-site', 'Presencial'],
    // The place says it already, in English.
    [at('Hybrid', [], true), 'hybrid', 'Hybrid'],
    [at('Remote', [], true), 'remote', 'Remote'],
    [at('Remote', [], true), 'unknown', 'Remote'],
    [at('On-site', [], true), 'on-site', 'On-site'],
    [at('Bolivia (On site)', [], true), 'on-site', 'Bolivia (On site)'],
    // It says another one.
    [at('Hybrid', [], true), 'on-site', 'Hybrid, Presencial'],
    // Not known, or new in the API.
    [at('Cochabamba', COCHABAMBA, true), 'unknown', 'Cochabamba, Remoto'],
    [at('Cochabamba', COCHABAMBA, true), 'something-new', 'Cochabamba, Remoto'],
    [at('Cochabamba', COCHABAMBA), 'constructor', 'Cochabamba'],
  ])('%j with the mode %s reads "%s"', (opening, mode, text) => {
    expect(placeText(opening, { mode, fromBolivia: 'yes', evidence: '' })).toBe(
      text,
    );
  });
});

describe('abroadPlace', () => {
  const placeOf = (opening: Partial<Opening>, mode?: string) =>
    abroadPlace(
      anOpening(opening),
      mode ? { mode, fromBolivia: 'yes', evidence: '' } : null,
    );

  it('leaves the ones of Bolivia as they are', () => {
    expect(placeOf({})).toBeNull();
    expect(placeOf({ ...forLatam('BO') })).toBeNull();
  });

  it.each<[Partial<Opening>, string | undefined, string, string]>([
    [abroad(['CL']), undefined, 'Chile, Remoto', 'Chile'],
    [abroad(['UY']), 'remote', 'Uruguay, Remoto', 'Uruguay'],
    [abroad(['CL']), 'hybrid', 'Chile, Híbrido', 'Chile'],
    // The main country goes first, although the API has them by their code.
    [
      abroad(['CL', 'PE'], { country: 'PE', region: 'latam' }),
      undefined,
      'Perú y Chile, Remoto',
      'Perú y Chile',
    ],
    [forLatam('MX'), undefined, 'Remoto LATAM', 'LATAM'],
    // Its site does not say the country of the company.
    [forLatam('ZZ'), undefined, 'Remoto LATAM', 'LATAM'],
    [forLatam('MX'), 'hybrid', 'LATAM, Híbrido', 'LATAM'],
    // Too many to name.
    [
      abroad(['CL', 'CO', 'PE'], { region: 'latam' }),
      undefined,
      'Remoto LATAM',
      'LATAM',
    ],
    // Not of the region, so it has its names.
    [
      abroad(['US', 'CA', 'MX']),
      undefined,
      'Estados Unidos, Canadá y México, Remoto',
      'Estados Unidos, Canadá y México',
    ],
    [
      abroad(['CL'], { remote: false, acceptedPlace: false }),
      undefined,
      'Chile',
      'Chile',
    ],
  ])('%j with the mode %s reads "%s"', (opening, mode, text, name) => {
    expect(placeOf(opening, mode)).toEqual({ text, name });
  });

  describe('with a list of cities that its site does not mark as remote', () => {
    const cities = 'Bogotá, Colombia / La Paz, Bolivia / Lima, Peru';
    const listed = (countries: string[], country = 'BO') =>
      abroad(countries, { country, location: cities, remote: false });
    const LATAM = { text: 'Remoto LATAM', name: 'LATAM' };

    it.each([
      ['of Bolivia', listed(['BO', 'CO', 'PE'])],
      ['of another country', listed(['BO', 'CO', 'PE'], 'CO')],
      [
        'also in his city',
        { ...listed(['BO', 'CO', 'PE']), acceptedCities: SANTA_CRUZ },
      ],
      [
        'also with a country out of the region',
        listed(['BO', 'CO', 'PE', 'US']),
      ],
    ])(
      'is "Remoto LATAM" when the AI says that it is remote: %s',
      (_, opening) => {
        expect(placeOf(opening, 'remote')).toEqual(LATAM);
      },
    );

    it('has the names of two countries, as the others', () => {
      expect(placeOf(listed(['BO', 'PE']), 'remote')).toEqual({
        text: 'Bolivia y Perú, Remoto',
        name: 'Bolivia y Perú',
      });
    });

    it.each(['hybrid', 'on-site', 'unknown', undefined])(
      'keeps its places with the mode %s',
      (mode) => {
        expect(placeOf(listed(['BO', 'CO', 'PE']), mode)).toBeNull();
      },
    );

    it('is not LATAM when its other countries are not', () => {
      expect(placeOf(listed(['BO', 'ES', 'US']), 'remote')).toBeNull();
      expect(placeOf(listed(['CA', 'MX', 'US'], 'US'), 'remote')).toEqual({
        text: 'Estados Unidos, Canadá y México, Remoto',
        name: 'Estados Unidos, Canadá y México',
      });
    });

    it('stays as it is with one country', () => {
      expect(placeOf(listed(['BO']), 'remote')).toBeNull();
      expect(placeOf(forLatam('BO'), 'remote')).toBeNull();
    });
  });

  it('has the published words of a country that nobody knows', () => {
    expect(placeOf(abroad(['ZZ']))).toBeNull();
  });
});
