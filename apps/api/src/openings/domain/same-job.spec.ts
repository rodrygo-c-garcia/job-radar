import { describe, expect, it } from 'vitest';
import {
  type ComparableOpening,
  groupSameJobs,
  isSameJob,
} from './same-job.js';

/** A real job, as each source publishes it. */
const evaluar: ComparableOpening = {
  sourceId: 'evaluar:nexocorp',
  title: 'SENIOR DATA ANALYST',
  company: 'NEXOCORP',
  location: 'SANTA CRUZ DE LA SIERRA',
  country: 'BO',
  remote: false,
  acceptedPlace: true,
};
const trabajito: ComparableOpening = {
  ...evaluar,
  sourceId: 'trabajito',
  title: 'Senior Data Analyst',
  company: 'Farmacorp',
  location: 'Santa Cruz',
};

type Changes = Partial<ComparableOpening>;

/** The answer must not depend on the order. */
function compare(first: Changes, second: Changes): boolean {
  const a = { ...evaluar, ...first };
  const b = { ...trabajito, ...second };
  const same = isSameJob(a, b);
  expect(isSameJob(b, a)).toBe(same);
  return same;
}

/** The same change in both. */
const compareBoth = (changes: Changes) => compare(changes, changes);

describe('isSameJob', () => {
  it.each([
    ['SENIOR DATA ANALYST', 'Senior Data Analyst'],
    ['PASANTE DE ECOMMERCE – IA', 'Pasante de Ecommerce - IA'],
    ['ANALISTA DE INFORMÁTICA', ' Analista de  Informatica.'],
  ])('knows the job "%s" as "%s"', (first, second) => {
    expect(compare({ title: first }, { title: second })).toBe(true);
  });

  it.each([
    ['Analista de Datos', 'Analista de Datos Senior'],
    ['Programador C++', 'Programador C#'],
    ['Programador C', 'Programador C#'],
  ])('keeps "%s" and "%s" apart', (first, second) => {
    expect(compare({ title: first }, { title: second })).toBe(false);
  });

  it('never joins two openings of one source', () => {
    expect(compareBoth({ sourceId: 'trabajito' })).toBe(false);
  });

  describe('company', () => {
    it.each([
      ['NEXOCORP', 'Farmacorp S.A.'],
      ['NEXOCORP S.R.L.', 'nexocorp'],
      ['BATEBOL SA', 'Batebol S.A.'],
      ['Batebol', 'BATEBOL, S. A.'],
      ['Indatta SRL', 'Indatta S.R.L.'],
      ['Glow Ltda.', 'GLOW'],
      ['Compañía Eléctrica S.A.M.', 'Compania Electrica'],
    ])('knows "%s" as "%s"', (first, second) => {
      expect(compare({ company: first }, { company: second })).toBe(true);
    });

    it.each([
      ['Banco Unión', 'Banco Ganadero'],
      ['Farmacorp', 'Farmacorp Logística'],
      // Not a legal ending: a part of the last word, or not at the end.
      ['Empresa', 'Empre'],
      ['SA Consultores', 'Consultores'],
    ])('keeps "%s" and "%s" apart', (first, second) => {
      expect(compare({ company: first }, { company: second })).toBe(false);
    });
  });

  describe('place', () => {
    it.each([
      ['SANTA CRUZ DE LA SIERRA', 'Santa Cruz'],
      ['Cóchabamba, Bolivia', 'COCHABAMBA'],
      ['WARNES', 'Warnes, Santa Cruz'],
    ])('knows "%s" as "%s"', (first, second) => {
      expect(compare({ location: first }, { location: second })).toBe(true);
    });

    it.each([
      ['SANTA CRUZ DE LA SIERRA', 'Cochabamba'],
      ['Santa Cruz / Cochabamba', 'Santa Cruz'],
      ['Warnes', 'Santa Cruz de la Sierra'],
      ['Warnes, Santa Cruz', 'Santa Cruz'],
      ['Quillacollo', 'Cochabamba'],
    ])('keeps "%s" and "%s" apart', (first, second) => {
      expect(compare({ location: first }, { location: second })).toBe(false);
    });

    it('keeps the same city of two countries apart', () => {
      expect(compare({}, { country: 'ES' })).toBe(false);
    });

    it('keeps his city apart from the one of another country', () => {
      const abroad = { location: 'Santa Cruz, Chile', acceptedPlace: false };
      expect(compare({ location: 'Santa Cruz' }, abroad)).toBe(false);
    });

    it('does not compare cities that are not accepted', () => {
      const place = { location: 'LA PAZ', acceptedPlace: false };
      expect(compareBoth(place)).toBe(false);
    });

    it('is the same for two remote openings, whatever their cities', () => {
      const remote = { location: 'remoto', remote: true };
      expect(compare({ location: 'LA PAZ', remote: true }, remote)).toBe(true);
      expect(compare({ remote: true }, remote)).toBe(true);
      // Its place was accepted for its description, which says it is remote.
      expect(compare({ location: 'LA PAZ' }, remote)).toBe(true);
      expect(compareBoth({ location: '', remote: true })).toBe(true);
    });

    it('compares two hybrid openings by their city', () => {
      const title = 'Developer (hybrid)';
      const other = { title, location: 'Cochabamba' };
      expect(compare({ title }, other)).toBe(false);
      expect(compare({ title }, { title })).toBe(true);
    });

    it('keeps a remote opening for another country apart', () => {
      const remote = { location: 'remoto', remote: true };
      expect(compare({ ...remote, acceptedPlace: false }, remote)).toBe(false);
    });

    it('keeps a job for Chile apart from the one for Peru', () => {
      const chile = { location: 'Remoto', remote: true, country: 'CL' };
      const peru = { ...chile, country: 'PE' };
      expect(compare(chile, peru)).toBe(false);
      expect(compare(chile, chile)).toBe(true);
      const onlyThere = { acceptedPlace: false };
      expect(
        compare(
          { ...chile, ...onlyThere, acceptedFrom: ['CL'] },
          { ...peru, ...onlyThere, acceptedFrom: ['PE'] },
        ),
      ).toBe(false);
      expect(
        compare({ ...chile, location: 'Santiago' }, { ...peru, remote: false }),
      ).toBe(false);
    });

    it('knows the same remote job for all the region in two countries', () => {
      const chile = { location: '', remote: true, country: 'CL' };
      const wide = { ...chile, acceptedFrom: ['latam'] };
      expect(compare(wide, { ...wide, country: 'PE' })).toBe(true);
      expect(
        compare(wide, { ...chile, country: 'BO', location: 'LATAM' }),
      ).toBe(true);
      // One of them is for one country.
      expect(compare(wide, { ...chile, country: 'PE' })).toBe(false);
    });

    it('knows it when only the text says that it is remote', () => {
      // An accepted place without one of his cities.
      const chile = { location: '', remote: false, country: 'CL' };
      const several = { ...chile, acceptedFrom: ['PE', 'BO'] };
      expect(
        compare(several, {
          ...chile,
          country: 'US',
          acceptedFrom: ['BO', 'PE'],
        }),
      ).toBe(true);
      expect(compare(several, { ...chile, acceptedFrom: ['BO'] })).toBe(false);
    });

    it('compares the country of the job, and not the one of its company', () => {
      const remote = { location: '', remote: true, acceptedPlace: false };
      const chile = { ...remote, country: 'CL', acceptedFrom: ['PE'] };
      expect(compare(chile, { ...chile, country: 'US' })).toBe(true);
      expect(compare(chile, { ...chile, acceptedFrom: ['CL'] })).toBe(false);
    });

    it('knows a company that lists several cities', () => {
      expect(compare({ location: 'Santa Cruz, La Paz' }, {})).toBe(true);
    });

    it('keeps a remote opening apart from one that is not', () => {
      expect(compare({}, { location: 'remoto', remote: true })).toBe(false);
    });
  });

  it.each(['', ' ', '–', 'S.A.'])(
    'never joins two openings with the company "%s"',
    (company) => {
      expect(compareBoth({ company })).toBe(false);
    },
  );

  it.each(['', ' ', '–'])(
    'never joins two openings with the title "%s"',
    (title) => {
      expect(compareBoth({ title })).toBe(false);
    },
  );
});

describe('groupSameJobs', () => {
  const group = (...openings: ComparableOpening[]) =>
    groupSameJobs(openings).map((job) =>
      job.map((opening) => openings.indexOf(opening)),
    );

  it('puts twins together, in the order they come', () => {
    const other = { ...evaluar, title: 'Pasante de Ecommerce - IA' };
    const otherTwin = { ...trabajito, title: 'PASANTE DE ECOMMERCE IA' };
    expect(group(evaluar, otherTwin, trabajito, other)).toEqual([
      [0, 2],
      [1, 3],
    ]);
    expect(group()).toEqual([]);
  });

  it('has at most one opening of each source in a job', () => {
    expect(group(evaluar, { ...evaluar }, trabajito)).toEqual([[0, 2], [1]]);
    expect(group(evaluar, { ...evaluar }, trabajito, { ...trabajito })).toEqual(
      [
        [0, 2],
        [1, 3],
      ],
    );
  });

  it('joins only openings that are the same as each other', () => {
    // The first one is the twin of both, which are not twins.
    const both = { ...evaluar, remote: true };
    const remote = { ...trabajito, location: 'remoto', remote: true };
    const onSite = { ...trabajito, sourceId: 'source:c' };
    expect(group(both, remote, onSite)).toEqual([[0, 1], [2]]);
  });
});
