import { describe, expect, it } from 'vitest';
import { aJob } from '../../../testing/openings';
import { countViews, filterJobs } from './filters';

const now = new Date('2026-12-26T19:00:00.000Z');

describe('filterJobs', () => {
  const jobs = [
    aJob(1, 90, { title: 'PROGRAMACIÓN WEB', company: 'Nimbo Labs' }),
    aJob(2, 80, {
      title: 'Desarrollador Java',
      location: 'COCHABAMBA',
      acceptedCities: ['Cochabamba'],
    }),
    aJob(3, null, { title: 'Analista', company: 'Compañía del Valle' }),
  ];
  const idsOf = (text: string, place: 'cochabamba' | null = null) =>
    filterJobs(jobs, { text, place }).map(({ opening }) => opening.id);

  it('lets everything pass without filters', () => {
    expect(idsOf('')).toEqual([1, 2, 3]);
    expect(idsOf('   ')).toEqual([1, 2, 3]);
  });

  it.each([
    ['programacion', [1]],
    ['PROGRAMACIÓN', [1]],
    ['nimbo', [1]],
    ['compania', [3]],
    ['desarr', [2]],
    ['  web  nimbo ', [1]],
    ['java nimbo', []],
    ['nada', []],
  ])('finds "%s" in titles and companies', (text, ids) => {
    expect(idsOf(text)).toEqual(ids);
  });

  it('joins the text with the place', () => {
    expect(idsOf('', 'cochabamba')).toEqual([2]);
    expect(idsOf('analista', 'cochabamba')).toEqual([]);
  });
});

describe('countViews', () => {
  it('counts each view', () => {
    const closed = { status: 'closed' } as const;
    const jobs = [
      aJob(1, 90),
      aJob(2, 90, {}, { status: 'interested' }),
      aJob(3, 90, closed, { status: 'interested' }),
      aJob(4, 90, closed, { status: 'applied' }),
      aJob(5, null, {}, { status: 'discarded' }),
      aJob(6, 40, closed),
    ];
    expect(
      countViews(jobs, now).map(({ value, count }) => [value, count]),
    ).toEqual([
      ['por-decidir', 2],
      ['me-interesan', 2],
      ['postuladas', 1],
      ['descartadas', 1],
      ['todas', 6],
    ]);
  });
});
