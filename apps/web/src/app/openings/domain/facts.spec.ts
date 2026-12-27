import { describe, expect, it } from 'vitest';
import { anOpening } from '../../../testing/openings';
import { type FactPart, factsOf } from './facts';

/** The 26th at 15:00 in Bolivia. */
const now = new Date('2026-12-26T19:00:00.000Z');
const ALL: FactPart[] = ['company', 'place', 'posted', 'closing'];

describe('factsOf', () => {
  it('tells who, where and when apart', () => {
    const opening = anOpening({
      company: 'Glow',
      location: 'SANTA CRUZ',
      postedAt: '2026-12-02T15:00:00.000Z',
      closesAt: '2027-01-03T03:59:59.000Z',
    });
    expect(factsOf(opening, ALL, now)).toEqual([
      { kind: 'company', text: 'Glow', isUrgent: false },
      { kind: 'place', text: 'Santa Cruz', isUrgent: false },
      { kind: 'posted', text: 'Publicada el 2 dic', isUrgent: false },
      { kind: 'closing', text: 'Cierra en 7 días', isUrgent: false },
    ]);
  });

  it('gives only the parts that it is asked for, in their order', () => {
    const kinds = factsOf(anOpening(), ['closing', 'company'], now).map(
      ({ kind }) => kind,
    );
    expect(kinds).toEqual(['closing', 'company']);
  });

  it('knows a remote job, also with a city', () => {
    const placeOf = (location: string, acceptedCities: string[]) =>
      factsOf(
        anOpening({ location, acceptedCities, remote: true }),
        ['place'],
        now,
      );
    expect(placeOf('', [])).toEqual([
      { kind: 'remote', text: 'Remoto', isUrgent: false },
    ]);
    expect(placeOf('COCHABAMBA', ['Cochabamba'])).toEqual([
      { kind: 'remote', text: 'Cochabamba, Remoto', isUrgent: false },
    ]);
  });

  it('does not take a town of his cities for a remote job', () => {
    const opening = anOpening({
      location: 'MONTERO',
      acceptedCities: ['Santa Cruz'],
    });
    expect(factsOf(opening, ['place'], now)).toEqual([
      { kind: 'place', text: 'Montero', isUrgent: false },
    ]);
  });

  it('has the mode that the AI read, with its place', () => {
    const placeOf = (mode: string) =>
      factsOf(anOpening({ remote: true }), ['place'], now, {
        mode,
        fromBolivia: 'yes',
        evidence: '',
      });
    expect(placeOf('hybrid')).toEqual([
      { kind: 'place', text: 'Santa Cruz, Híbrido', isUrgent: false },
    ]);
    expect(placeOf('remote')).toEqual([
      { kind: 'remote', text: 'Santa Cruz, Remoto', isUrgent: false },
    ]);
  });

  it('warns of a near closing', () => {
    const opening = anOpening({ closesAt: '2026-12-29T03:59:59.000Z' });
    expect(factsOf(opening, ['closing'], now)).toEqual([
      { kind: 'closing', text: 'Cierra en 2 días', isUrgent: true },
    ]);
  });

  it('leaves out what the posting does not say', () => {
    const opening = anOpening({
      company: ' ',
      location: '',
      acceptedPlace: false,
      acceptedCities: [],
    });
    expect(factsOf(opening, ['company', 'place'], now)).toEqual([]);
  });
});
