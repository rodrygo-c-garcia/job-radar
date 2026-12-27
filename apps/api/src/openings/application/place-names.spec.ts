import { expect, it } from 'vitest';
import { countryOfPlace, isInHisCities } from './place-names.js';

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
])('knows whether "%s" of %s is one of his cities', (location, country, is) => {
  expect(isInHisCities({ location, country })).toBe(is);
});
