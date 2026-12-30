import { describe, expect, it } from 'vitest';
import { isForAnotherCountry } from './remote-reach.js';

const title = 'Backend Developer';

describe('isForAnotherCountry', () => {
  it.each([
    'Remote - Mexico',
    'Remoto (México)',
    'Remoto (solo Colombia)',
    'Bogotá, Colombia',
    'Colombia',
    'US only',
    'Remote, U.S.',
    'Remote USA',
    'Remote: Mexico',
    'Remote in the United States',
    'EE. UU.',
    'New York, NY, US',
    'Remote - Europe',
    'Central America',
    // The same name as a city of Bolivia.
    'La Paz, Honduras',
    'La Paz, Baja California Sur, México',
    'Santa Cruz, Argentina',
    'Remote - Trinidad, Uruguay',
  ])('finds it in the place "%s"', (location) => {
    expect(isForAnotherCountry({ title, location })).toBe(true);
  });

  it.each([
    '',
    'Remote',
    'La Paz',
    'LATAM',
    'Remote (Bolivia)',
    'Remote - Latin America',
    'Remoto, Latinoamérica',
    'South America',
    'Worldwide',
    'Desde cualquier lugar',
    'Mexico, Colombia or Bolivia',
    'US or LATAM',
    'LATAM (Mexico only)',
    'Bolivia, Plurinational State of',
    // Streets, zones and time zones are not where the job is.
    'La Paz, calle México',
    'La Paz, Av. Brasil 120',
    'La Paz, Plazuela San Martín',
    'Remote, US time zones',
    'Remote, US/Eastern hours',
    'Remote (HQ: US)',
    'C/ España, La Paz',
    // A city of Bolivia is as good as its name.
    'La Paz / Santiago, Chile',
    'La Paz o Bogotá, Colombia',
    'Sucre / Quito, Ecuador',
  ])('does not find it in the place "%s"', (location) => {
    expect(isForAnotherCountry({ title, location })).toBe(false);
  });

  it.each([
    ['Java Developer (Remote - Mexico)', 'Remote', true],
    ['Java Developer - Colombia', '', true],
    ['Developer (Santa Cruz, Chile)', 'Remote', true],
    ['Developer (Santa Cruz, Chile)', 'La Paz', false],
    ['QA Engineer (Remote LATAM)', 'Mexico', false],
    ['QA Engineer (Bolivia)', 'Bogotá, Colombia', false],
    ['Developer (Cochabamba o Lima, Perú)', 'Remote', false],
    ['Developer - Santa Cruz / Perú', 'Remote', false],
    // What the job is about.
    ['Backend Developer (US/Canada hours)', 'Remote', false],
    ['Developer (US or EU time zones)', 'Remote', false],
    ['Desarrollador React (Cliente: USA)', 'Remoto', false],
    ['Java Developer (Spring, Jersey)', 'Remote', false],
    ['Developer for a US client', 'Remote', false],
    ['Developer (US-based company)', 'Remote', false],
    ['Ejecutivo de ventas Colombia', 'Remote', false],
  ])('reads the title "%s" in "%s" as %s', (...args) => {
    const [ofJob, location, expected] = args;
    expect(isForAnotherCountry({ title: ofJob, location })).toBe(expected);
  });
});
