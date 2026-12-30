import { describe, expect, it } from 'vitest';
import {
  countryOfPlace,
  isInHisCities,
  mayBeInHisCities,
} from './place-names.js';

it.each([
  ['Santa Cruz de la Sierra - Bolivia (On site)', 'BO'],
  ['LATAM', 'BO'],
  ['', 'BO'],
  ['Montero', 'BO'],
  ['Colombia / Bolivia', 'BO'],
  // His cities count, although Bolivia is not named.
  ['Santa Cruz, Cochabamba or Bogota, Colombia', 'BO'],
  ['Bogota, Colombia', 'CO'],
  ['Remote - Mexico', 'MX'],
  // The same name in another country.
  ['Santa Cruz, Chile', 'CL'],
  ['Santa Cruz, Argentina', 'AR'],
  ['La Paz, Honduras', 'HN'],
  // Two places.
  ['La Paz / Santiago, Chile', 'CL'],
  ['Santa Cruz / Santiago, Chile', 'BO'],
])('gives to "%s", of a company of Bolivia, the country %s', (place, code) => {
  expect(countryOfPlace(place, 'BO')).toBe(code);
});

it.each([
  ['Santa Cruz, Bolivia', 'BO', true],
  ['MONTERO', 'BO', true],
  ['La Paz / Cochabamba', 'BO', true],
  ['La Paz', 'BO', false],
  ['Av. Warnes, La Paz', 'BO', false],
  ['LATAM', 'BO', false],
  // Another one, in Spain.
  ['Santa Cruz', 'ES', false],
  ['Santa Cruz, Chile', 'BO', false],
])('knows whether "%s" of %s is one of his cities', (location, country, is) => {
  expect(isInHisCities({ location, country })).toBe(is);
});

describe('mayBeInHisCities', () => {
  const job = {
    title: 'Desarrollador Java',
    location: 'Bolivia',
    country: 'BO',
    description: 'La oficina está en Santa Cruz.',
  };

  it.each([
    'Bolivia',
    '',
    ' ',
    'LATAM',
    'Hybrid',
    'Bolivia (Híbrido)',
    'On-site',
    'Bolivia preferred',
    'Any city / Remote',
    'A nivel nacional',
  ])('believes the text when the place is "%s"', (location) => {
    expect(mayBeInHisCities({ ...job, location })).toBe(true);
  });

  it.each([
    'La Paz',
    'LA PAZ, BOLIVIA',
    'Riberalta',
    'PANDO',
    'Av. Santa Cruz, La Paz',
    'Colombia',
    'Mexico / Remote',
  ])('does not, when the place is "%s"', (location) => {
    expect(mayBeInHisCities({ ...job, location })).toBe(false);
  });

  it.each([
    ['Backend Developer - Cochabamba', 'Texto inventado.', true],
    ['BACKEND EN MONTERO', '', true],
    ['Backend', 'Trabajo en oficina.\nCiudad: warnes', true],
    // In doubt, any of his cities is enough.
    ['Backend', 'Oficinas en La Paz y Santa Cruz.', true],
    ['Backend', 'La oficina está en La Paz.', false],
    ['Backend', 'La Paz, Av. Santa Cruz 120.', false],
    // They are towns, and here only words.
    ['Backend', 'Clientes mineros. Turnos de la guardia.', false],
    ['Backend', '', false],
  ])('reads "%s" with "%s"', (title, description, expected) => {
    expect(mayBeInHisCities({ ...job, title, description })).toBe(expected);
  });

  it('is not of another country', () => {
    expect(mayBeInHisCities({ ...job, country: 'ES' })).toBe(false);
  });
});
