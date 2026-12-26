import { describe, expect, it } from 'vitest';
import { canBeDoneFrom, type RemoteReach } from './remote-reach.js';

/** A company of Bolivia that says nothing more. */
const remote: RemoteReach = {
  title: 'Backend Developer',
  description: 'Texto inventado.',
  location: 'Remote',
  country: 'BO',
};
const fromBolivia = (changes: Partial<RemoteReach>) =>
  canBeDoneFrom(['BO'], { ...remote, ...changes });

describe('canBeDoneFrom', () => {
  it('trusts the country when nothing else is said', () => {
    expect(fromBolivia({})).toBe(true);
    expect(fromBolivia({ location: '' })).toBe(true);
    expect(fromBolivia({ country: 'CO' })).toBe(false);
    expect(fromBolivia({ country: 'PE', location: 'Lima' })).toBe(false);
  });

  it.each([
    'LATAM',
    'Remote (Bolivia)',
    'Remote - Latin America',
    'Remoto, Latinoamérica',
    'América Latina',
    'South America',
    'Sudamérica (remoto)',
    'Anywhere',
    'Worldwide',
    'Desde cualquier lugar',
    'Mexico, Colombia or Bolivia',
    'US or LATAM',
    'Bolivia, Plurinational State of',
  ])('accepts the place "%s", whatever the country', (location) => {
    expect(fromBolivia({ location })).toBe(true);
    expect(fromBolivia({ location, country: 'US' })).toBe(true);
  });

  it.each([
    'Colombia',
    'Remote - Mexico',
    'Remoto (México)',
    'US only',
    'Remote, U.S.',
    'Remote USA',
    'EE. UU.',
    'Anywhere in the US',
    'Europe',
    'Central America',
    'LATAM (Mexico only)',
  ])('rejects the place "%s"', (location) => {
    expect(fromBolivia({ location })).toBe(false);
  });

  it.each([
    'You must reside in Colombia.',
    'Candidates must currently be based in Bogotá, Colombia.',
    'You need to live in the United States',
    'US only',
    'Only for candidates in Mexico',
    'This position is open to US residents only.',
    'Remote - Mexico',
    '100% remoto desde Argentina',
    'Residir en Perú (excluyente)',
    'Solo para residentes en Chile',
    'You must be authorized to work in the U.S.',
  ])('rejects the description "%s"', (description) => {
    expect(fromBolivia({ description })).toBe(false);
    expect(fromBolivia({ description, location: 'LATAM' })).toBe(false);
    // The place is more exact than a phrase.
    expect(fromBolivia({ description, location: 'Bolivia' })).toBe(true);
  });

  it.each([
    'We are a company based in Miami, United States.',
    'Work with clients in the US and Mexico.',
    'You must be based in Latin America.',
    'You must reside in Colombia, Peru or Bolivia.',
    'Must be available in US time zones.',
    'Remote in US hours',
    'You must be based in La Paz, working for a US company',
    'You do not need to live in the United States.',
    'No es necesario residir en Colombia.',
    'Contact us only if you are interested in Mexico.',
    'El salario es de 1000 $us solo por contrato.',
    'Trabajo remoto para clientes de Estados Unidos.',
  ])('keeps the description "%s"', (description) => {
    expect(fromBolivia({ description })).toBe(true);
  });

  it('accepts another country that takes candidates from the region', () => {
    const description = 'Candidates from Latin America are welcome.';
    expect(fromBolivia({ country: 'US', description })).toBe(true);
    // An advantage of the job, not where it can be done.
    expect(
      fromBolivia({ country: 'US', description: 'Work from anywhere.' }),
    ).toBe(false);
    expect(
      fromBolivia({ country: 'US', description: 'We are leaders in LATAM.' }),
    ).toBe(false);
  });

  it('reads the limit of a title', () => {
    expect(fromBolivia({ title: 'Java Developer (Remote - Mexico)' })).toBe(
      false,
    );
    expect(fromBolivia({ title: 'Ejecutivo de ventas Colombia' })).toBe(true);
  });
});
