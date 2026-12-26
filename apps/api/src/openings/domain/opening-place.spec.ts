import { describe, expect, it } from 'vitest';
import { isAcceptedPlace, type OpeningPlace } from './opening-place.js';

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

  it('accepts remote work from any place', () => {
    const remote = { ...elsewhere, country: 'PE', location: 'Lima' };
    expect(isAcceptedPlace({ ...remote, remote: true })).toBe(true);
    expect(isAcceptedPlace({ ...remote, description: '100% remoto' })).toBe(
      true,
    );
  });
});
