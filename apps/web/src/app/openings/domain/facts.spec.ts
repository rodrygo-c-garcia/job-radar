import { describe, expect, it } from 'vitest';
import { abroad, anOpening } from '../../../testing/openings';
import { type FactPart, factsOf } from './facts';

/** The 26th at 15:00 in Bolivia. */
const now = new Date('2026-12-26T19:00:00.000Z');
const ALL: FactPart[] = ['company', 'place', 'posted', 'found', 'closing'];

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
      {
        kind: 'posted',
        text: 'Publicada hace 24 días, el 2 dic',
        isUrgent: false,
      },
      { kind: 'closing', text: 'Cierra en 7 días', isUrgent: false },
    ]);
  });

  it('tags a recent one, in the list and in the detail', () => {
    const tagsOf = (postedAt: string | null) =>
      factsOf(anOpening({ postedAt }), ['age', 'posted'], now).map(
        ({ text, tag }) => [text, tag],
      );
    expect(tagsOf('2026-12-19T15:00:00.000Z')).toEqual([
      ['Publicada hace 7 días', 'Reciente'],
      ['Publicada hace 7 días, el 19 dic', 'Reciente'],
    ]);
    expect(tagsOf('2026-12-18T15:00:00.000Z')).toEqual([
      ['Publicada hace 8 días', undefined],
      ['Publicada hace 8 días, el 18 dic', undefined],
    ]);
  });

  it('says that the date is not known, and when it was found', () => {
    const opening = anOpening({
      postedAt: null,
      firstSeenAt: '2026-12-26T15:00:00.000Z',
    });
    expect(factsOf(opening, ['age'], now)).toEqual([
      { kind: 'posted', text: 'No dice cuándo se publicó', isUrgent: false },
    ]);
    expect(factsOf(opening, ['posted', 'found'], now)).toEqual([
      { kind: 'posted', text: 'No dice cuándo se publicó', isUrgent: false },
      { kind: 'found', text: 'La encontramos el 26 dic', isUrgent: false },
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

  it('says LATAM, and not the cities, for a remote job of several countries', () => {
    const opening = anOpening({
      location: 'Bogotá, Colombia / La Paz, Bolivia / Lima, Peru',
      countries: ['BO', 'CO', 'PE'],
      acceptedCities: [],
    });
    const placeOf = (mode: string) =>
      factsOf(opening, ['place'], now, {
        mode,
        fromBolivia: 'unknown',
        evidence: '',
      });
    expect(placeOf('remote')).toEqual([
      {
        kind: 'remote',
        text: 'Remoto LATAM',
        isUrgent: false,
        abroad: 'LATAM',
      },
    ]);
    expect(placeOf('hybrid')).toEqual([
      {
        kind: 'place',
        text: 'Bogotá, Colombia / La Paz, Bolivia / Lima, Peru, Híbrido',
        isUrgent: false,
      },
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

  it('has the country of a job of another one, which stands out', () => {
    expect(factsOf(anOpening(abroad(['CL'])), ['place'], now)).toEqual([
      {
        kind: 'remote',
        text: 'Chile, Remoto',
        isUrgent: false,
        abroad: 'Chile',
      },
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
