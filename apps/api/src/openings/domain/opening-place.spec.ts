import { describe, expect, it } from 'vitest';
import {
  findAcceptedCities,
  isAcceptedPlace,
  type OpeningPlace,
} from './opening-place.js';

const elsewhere: OpeningPlace = {
  title: 'DESARROLLADOR DE SOFTWARE',
  description: 'Texto inventado.',
  location: 'LA PAZ',
  country: 'BO',
  remote: false,
};

describe('isAcceptedPlace', () => {
  it.each([
    'SANTA CRUZ DE LA SIERRA',
    'Santa Cruz',
    'COCHABAMBA',
    'Cóchabamba, Bolivia',
    'La Paz / Santa  Cruz',
  ])('accepts %s in Bolivia', (location) => {
    expect(isAcceptedPlace({ ...elsewhere, location })).toBe(true);
  });

  it.each([
    ['LA PAZ', 'BO'],
    ['', 'BO'],
    ['SANTA CRUZ DE LA SIERRA', 'ES'],
    ['Cochabamba', 'PE'],
  ])('rejects "%s" in %s', (location, country) => {
    expect(isAcceptedPlace({ ...elsewhere, location, country })).toBe(false);
  });

  const modes = [
    ['on site', { description: 'Modalidad presencial.' }],
    ['hybrid', { description: 'Modalidad híbrida.' }],
    ['remote', { remote: true }],
  ] as const;

  it.each([
    'Montero',
    'WARNES',
    'La Guardia',
    'Cotoca, Santa Cruz',
    'El Torno (Santa Cruz)',
    'Porongo',
    'Portachuelo',
    'Mineros',
    'Camiri - Bolivia',
    'Quillacollo',
    'Sacaba, Cochabamba',
    'Tiquipaya',
    'Colcapirhua',
    'Vinto',
    'Montero y La Paz',
  ])('accepts %s in the three ways of working', (location) => {
    for (const [, mode] of modes) {
      expect(isAcceptedPlace({ ...elsewhere, ...mode, location })).toBe(true);
    }
  });

  it.each(['La Paz', 'El Alto', 'Tarija', 'Vinto, Oruro', ''])(
    'accepts "%s" only when it is fully remote',
    (location) => {
      expect(
        modes.map(([, mode]) =>
          isAcceptedPlace({ ...elsewhere, ...mode, location }),
        ),
      ).toEqual([false, false, true]);
    },
  );

  it.each([
    ['La Guardia', 'US'],
    ['La Guardia', 'VE'],
    ['Montero', 'MX'],
    ['Santa Cruz', 'CL'],
    // The source did not say the country, but the place does.
    ['Santa Cruz, Chile', 'BO'],
    ['Santa Cruz de Tenerife', 'BO'],
    // A street or a person.
    ['Av. Warnes 123, La Paz', 'BO'],
    ['Calle Ignacio Warnes, La Paz', 'BO'],
    ['Edificio Montero, La Paz', 'BO'],
    ['Calle Santa Cruz, La Paz', 'BO'],
    ['Centros mineros, Potosí', 'BO'],
  ])('is not fooled by "%s" in %s', (location, country) => {
    expect(isAcceptedPlace({ ...elsewhere, location, country })).toBe(false);
  });

  it('accepts remote work that can be done from Bolivia', () => {
    expect(isAcceptedPlace({ ...elsewhere, remote: true })).toBe(true);
    expect(isAcceptedPlace({ ...elsewhere, description: '100% remoto' })).toBe(
      true,
    );
    const region = { ...elsewhere, country: 'US', location: 'LATAM' };
    expect(isAcceptedPlace({ ...region, remote: true })).toBe(true);
    expect(isAcceptedPlace(region)).toBe(false);
  });

  it.each([
    'Cochabamba, calle Jordán',
    'Calle Jordán 0345, Cochabamba',
    'Santa Cruz, Av. Brasil',
    'Warnes, zona Chile',
  ])('does not take the street of "%s" for a country', (location) => {
    expect(isAcceptedPlace({ ...elsewhere, location })).toBe(true);
  });

  it('does not take a street for the country of a remote job', () => {
    const location = 'La Paz, calle México';
    expect(isAcceptedPlace({ ...elsewhere, location, remote: true })).toBe(
      true,
    );
  });

  it('does not take a time zone for a street', () => {
    const abroad = { ...elsewhere, country: 'US', remote: true };
    expect(isAcceptedPlace({ ...abroad, location: 'Zona LATAM' })).toBe(true);
    expect(
      isAcceptedPlace({ ...abroad, location: 'Zona horaria de Perú' }),
    ).toBe(false);
  });

  it('rejects remote work that is only for another country', () => {
    const abroad = { ...elsewhere, country: 'PE', location: 'Lima' };
    expect(isAcceptedPlace({ ...abroad, remote: true })).toBe(false);
    expect(isAcceptedPlace({ ...abroad, description: '100% remoto' })).toBe(
      false,
    );
    expect(isAcceptedPlace({ ...elsewhere, location: 'Remote - Mexico' })).toBe(
      false,
    );
  });

  it('keeps an accepted city whatever its text says of other countries', () => {
    const description = 'Remoto. Residir en Chile.';
    expect(
      isAcceptedPlace({ ...elsewhere, location: 'Cochabamba', description }),
    ).toBe(true);
  });
});

describe('findAcceptedCities', () => {
  it.each([
    ['Santa Cruz', ['Santa Cruz']],
    ['Santa Cruz de la Sierra, La Paz', ['Santa Cruz']],
    // Here "Santa Cruz" and "Cochabamba" are the departments.
    ['Warnes, Santa Cruz', ['Warnes']],
    ['Quillacollo - Cochabamba', ['Quillacollo']],
    ['Warnes, Santa Cruz de la Sierra', ['Santa Cruz', 'Warnes']],
    ['La Paz', []],
  ])('finds in "%s" %j', (location, expected) => {
    expect(findAcceptedCities({ location, country: 'BO' })).toEqual(expected);
  });
});
