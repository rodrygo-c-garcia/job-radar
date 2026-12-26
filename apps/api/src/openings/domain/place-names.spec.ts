import { describe, expect, it } from 'vitest';
import { findCountries, isWideRegion } from './place-names.js';

describe('findCountries', () => {
  it.each([
    ['Santa Cruz de la Sierra - Bolivia (On site)', ['BO']],
    ['Bolivia (Plurinational State of)', ['BO']],
    ['Remote - México / Brasil', ['MX', 'BR']],
    ['Germany', ['DE']],
    ['República Dominicana', ['DO']],
    ['Remote USA', ['US']],
    ['LATAM', []],
    ['Hybrid', []],
    // Streets and cities of Bolivia, and also islands.
    ['Av. San Martín, Santa Lucía', []],
  ])('finds in "%s" %j', (place, expected) => {
    expect(findCountries(place)).toEqual(expected);
  });
});

describe('isWideRegion', () => {
  it.each([
    ['LATAM', true],
    ['Remote - Latin America', true],
    ['Anywhere', true],
    ['LATAM, Colombia', false],
    ['Europe', false],
    ['Santa Cruz', false],
    ['', false],
  ])('says that "%s" is %s', (place, expected) => {
    expect(isWideRegion(place)).toBe(expected);
  });
});
