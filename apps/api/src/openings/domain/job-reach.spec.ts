import { describe, expect, it } from 'vitest';
import {
  canBeDoneFromBolivia,
  countriesOf,
  type JobReach,
  mainCountryOf,
  regionOf,
} from './job-reach.js';

const ofBolivia: JobReach = {
  title: 'DESARROLLADOR DE SOFTWARE',
  location: 'SANTA CRUZ DE LA SIERRA',
  country: 'BO',
  remote: false,
};
const remote: JobReach = { ...ofBolivia, location: '', remote: true };

describe('canBeDoneFromBolivia', () => {
  it.each([
    [undefined, 'unknown'],
    [[], 'unknown'],
    [['BO'], 'yes'],
    [['CL', 'BO'], 'yes'],
    [['latam'], 'yes'],
    [['world'], 'yes'],
    [['ES', 'latam'], 'yes'],
    [['CL'], 'no'],
    [['CL', 'PE'], 'no'],
  ])('answers for %j %s', (acceptedFrom, expected) => {
    expect(canBeDoneFromBolivia(acceptedFrom)).toBe(expected);
  });
});

describe('mainCountryOf', () => {
  it.each([
    ['the one given, when nobody says who is accepted', 'CL', undefined, 'CL'],
    ['the one of the company, for all the region', 'CL', ['latam'], 'CL'],
    ['the one given, when it is accepted', 'CL', ['PE', 'CL'], 'CL'],
    ['an accepted one, and not the company', 'CL', ['PE', 'CO'], 'PE'],
    // A region accepts it too, although the list names another one.
    ['the one given, for its region', 'BO', ['latam', 'CL'], 'BO'],
    ['the one given, for its region at the end', 'BO', ['CL', 'latam'], 'BO'],
    ['the one given, for the world', 'ES', ['world', 'CL'], 'ES'],
    ['an accepted one, out of the region', 'ES', ['latam', 'CL'], 'CL'],
  ])('is %s', (_, country, acceptedFrom, expected) => {
    expect(mainCountryOf({ country, acceptedFrom })).toBe(expected);
  });
});

describe('countriesOf', () => {
  it.each<[Partial<JobReach>, string[]]>([
    [{}, ['BO']],
    [{ location: 'LATAM', remote: true }, ['BO']],
    [{ location: 'Mexico / Remote', country: 'MX' }, ['MX']],
    // By its place.
    [{ location: 'Santa Cruz / Santiago, Chile' }, ['BO', 'CL']],
    [{ location: 'Perú / Chile', country: 'PE' }, ['CL', 'PE']],
    // When it is done, and not where.
    [{ location: 'Remote, US or EU time zones' }, ['BO']],
    // What the source says as data is first, once and in the same order.
    [{ country: 'CL', acceptedFrom: ['PE', 'CL', 'PE'] }, ['CL', 'PE']],
    [{ country: 'CL', acceptedFrom: ['CL', 'PE'] }, ['CL', 'PE']],
    [
      { country: 'PE', acceptedFrom: ['PE'], location: 'Santiago, Chile' },
      ['PE'],
    ],
    [{ country: 'CL', acceptedFrom: ['latam'] }, ['CL']],
  ])('of %j are %j', (changes, expected) => {
    expect(countriesOf({ ...ofBolivia, ...changes })).toEqual(expected);
  });
});

describe('regionOf', () => {
  it.each<Partial<JobReach>>([
    { location: 'LATAM' },
    // The place says enough: nobody goes to an office in all of it.
    { location: 'LATAM', remote: false },
    { location: 'Remote - Latin America', country: 'CL' },
    { country: 'CL', acceptedFrom: ['latam'] },
    { country: 'CL', acceptedFrom: ['world'], location: 'Santiago' },
    { country: 'CL', acceptedFrom: ['CL', 'PE'] },
    { country: 'CL', acceptedFrom: ['CL', 'PE', 'US'] },
    { country: 'CL', location: 'Chile / Perú' },
    { remote: false, title: 'QA (Remoto)', location: 'Chile / Perú' },
  ])('is latam for %j', (changes) => {
    expect(regionOf({ ...remote, ...changes })).toBe('latam');
  });

  it.each<Partial<JobReach>>([
    {},
    { location: 'Bolivia' },
    { location: 'Mexico / Remote', country: 'MX' },
    { country: 'CL', acceptedFrom: ['CL'] },
    { country: 'CL', acceptedFrom: ['CL', 'CL'] },
    // Several countries, but not of the region.
    { country: 'US', acceptedFrom: ['CA', 'US'] },
    { country: 'US', acceptedFrom: ['CA', 'MX', 'US'] },
    { country: 'US', location: 'Canada / United States' },
    // An office is in one of them.
    { location: 'Santa Cruz / Santiago, Chile', remote: false },
    { location: 'Chile / Perú', country: 'CL', remote: false },
    // The source knows better than its place.
    { location: 'LATAM', country: 'CL', acceptedFrom: ['CL'] },
  ])('is none for %j', (changes) => {
    expect(regionOf({ ...remote, ...changes })).toBeNull();
  });
});
