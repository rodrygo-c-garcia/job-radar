import { describe, expect, it } from 'vitest';
import { abroad, aJob } from '../../../testing/openings';
import { addressOf, countViews, filterJobs } from './filters';
import { readView } from './mark';
import { ANYWHERE, readWhere } from './where';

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
  const idsOf = (text: string, where = ANYWHERE) =>
    filterJobs(jobs, { text, where }).map(({ opening }) => opening.id);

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
    const { where } = readWhere('', 'cochabamba');
    expect(idsOf('', where)).toEqual([2]);
    expect(idsOf('analista', where)).toEqual([]);
  });

  it('joins the text with the country', () => {
    const chilean = aJob(4, 80, { ...abroad(['CL']), title: 'Java' });
    const { where } = readWhere('cl', '');
    const all = [...jobs, chilean];
    expect(filterJobs(all, { text: 'java', where })).toEqual([chilean]);
  });
});

describe('addressOf', () => {
  it.each([
    ['', '', ''],
    ['', 'remoto', ''],
    ['bo', 'santa-cruz', 'postuladas'],
    ['cl', '', 'todas'],
  ])('is what was read: pais=%s, lugar=%s, ver=%s', (pais, lugar, ver) => {
    const { where } = readWhere(pais, lugar);
    expect(addressOf({ text: 'java', where, view: readView(ver) })).toEqual({
      q: 'java',
      pais,
      lugar,
      ver,
    });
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
