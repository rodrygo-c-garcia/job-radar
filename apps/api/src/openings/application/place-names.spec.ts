import { expect, it } from 'vitest';
import { countryOfPlace } from './place-names.js';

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
