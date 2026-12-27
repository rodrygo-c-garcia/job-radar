import { describe, expect, it } from 'vitest';
import { isInPlace, isRemote, placeText, readPlace } from './place';

const at = (location: string, remote = false, acceptedPlace = true) => ({
  location,
  remote,
  acceptedPlace,
});

describe('readPlace', () => {
  it.each(['santa-cruz', 'cochabamba', 'remoto'])('knows "%s"', (value) => {
    expect(readPlace(value)).toBe(value);
  });

  it.each([undefined, '', 'la-paz'])('takes %s as every place', (value) => {
    expect(readPlace(value)).toBeNull();
  });
});

describe('isInPlace', () => {
  it('lets everything pass without a place', () => {
    expect(isInPlace(at('LA PAZ', false, false), null)).toBe(true);
  });

  it('finds a city whatever its case and accents', () => {
    expect(isInPlace(at('SANTA CRUZ DE LA SIERRA'), 'santa-cruz')).toBe(true);
    expect(isInPlace(at('Cóchabamba, Bolivia'), 'cochabamba')).toBe(true);
    expect(isInPlace(at('Cochabamba'), 'santa-cruz')).toBe(false);
  });

  it('finds the remote ones, also when they name a city', () => {
    expect(isInPlace(at('Santa Cruz', true), 'remoto')).toBe(true);
    expect(isInPlace(at('Santa Cruz', true), 'santa-cruz')).toBe(true);
    expect(isInPlace(at('Santa Cruz'), 'remoto')).toBe(false);
  });
});

describe('isRemote', () => {
  it('knows that another accepted place is accepted for being remote', () => {
    expect(isRemote(at('LA PAZ'))).toBe(true);
    expect(isRemote(at('LA PAZ', false, false))).toBe(false);
  });
});

describe('placeText', () => {
  it.each([
    [at('SANTA CRUZ DE LA SIERRA'), 'Santa Cruz de la Sierra'],
    [at('Cochabamba', true), 'Cochabamba, Remoto'],
    [at('Remoto', true), 'Remoto'],
    [at('', true), 'Remoto'],
    [at('', false, false), ''],
  ])('%j reads "%s"', (opening, text) => {
    expect(placeText(opening)).toBe(text);
  });

  it.each([
    [at('SANTA CRUZ'), 'hybrid', 'Santa Cruz, Híbrido'],
    [at('Cochabamba'), 'on-site', 'Cochabamba, Presencial'],
    [at('Santa Cruz'), 'remote', 'Santa Cruz, Remoto'],
    // What the AI read wins over the mark of the site.
    [at('LA PAZ', true), 'hybrid', 'La Paz, Híbrido'],
    [at('La Paz (Híbrido)', true), 'hybrid', 'La Paz (Híbrido)'],
    [at('', true), 'on-site', 'Presencial'],
    // Not known, or new in the API.
    [at('Cochabamba', true), 'unknown', 'Cochabamba, Remoto'],
    [at('Cochabamba', true), 'something-new', 'Cochabamba, Remoto'],
    [at('Cochabamba'), 'constructor', 'Cochabamba'],
  ])('%j with the mode %s reads "%s"', (opening, mode, text) => {
    expect(placeText(opening, { mode, fromBolivia: 'yes', evidence: '' })).toBe(
      text,
    );
  });
});
