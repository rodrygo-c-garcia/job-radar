import { expect, it } from 'vitest';
import { foreignPlaceOf } from './job-reach.js';

const job = {
  title: 'Desarrollador',
  location: '',
  country: 'CL',
  remote: false,
};
const none = { place: '', country: null, region: null, isRemote: true };

it.each([
  [{ location: 'Santiago' }, { place: 'Santiago', country: 'Chile' }],
  [
    { location: 'Lima', country: 'PE' },
    { place: 'Lima', country: 'Perú' },
  ],
  // The place already says it, in any language and inside a name too.
  [{ location: 'Lima, Perú', country: 'PE' }, { place: 'Lima, Perú' }],
  [{ location: 'LIMA, PERU', country: 'PE' }, { place: 'LIMA, PERU' }],
  [{ location: 'Mexico', country: 'MX' }, { place: 'Mexico' }],
  [{ location: 'Santiago de Chile' }, { place: 'Santiago de Chile' }],
  // Of a region.
  [{ acceptedFrom: ['latam'] }, { region: 'LATAM' }],
  [{ acceptedFrom: ['CL', 'PE'] }, { region: 'LATAM' }],
  [{ location: 'Remote - LATAM' }, { region: 'LATAM' }],
  [
    { location: 'Santiago', acceptedFrom: ['latam'] },
    { place: 'Santiago', region: 'LATAM' },
  ],
  [
    { location: 'Chile / Perú', acceptedFrom: ['CL', 'PE'] },
    { place: 'Chile / Perú' },
  ],
])('of %j is %j', (changes, expected) => {
  const opening = { ...job, remote: true, ...changes };
  expect(foreignPlaceOf(opening)).toEqual({ ...none, ...expected });
});

it('is of the country that it accepts, and not of its company', () => {
  const remote = { ...job, remote: true };
  expect(foreignPlaceOf({ ...remote, acceptedFrom: ['PE'] })).toEqual({
    ...none,
    country: 'Perú',
  });
  expect(foreignPlaceOf({ ...remote, acceptedFrom: ['BO'] })).toBeNull();
});

it('says whether it is remote, by the source or by its words', () => {
  expect(foreignPlaceOf(job)).toMatchObject({ isRemote: false });
  expect(foreignPlaceOf({ ...job, title: 'QA (Remoto)' })).toMatchObject({
    isRemote: true,
  });
});

it.each(['SANTA CRUZ', 'LATAM', 'Remote', 'Colombia / Bolivia', ''])(
  'is nothing for "%s" of Bolivia',
  (location) => {
    const opening = { ...job, location, country: 'BO', remote: true };
    expect(foreignPlaceOf(opening)).toBeNull();
  },
);
