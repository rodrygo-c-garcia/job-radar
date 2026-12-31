import { describe, expect, it } from 'vitest';
import { abroad, aJob, aMatch, forLatam } from '../../../testing/openings';
import { filterJobs } from './filters';
import { readView } from './mark';
import type { Job } from './opening';
import { ANYWHERE, readWhere, type Where } from './where';
import { whereGroups } from './where-options';

const now = new Date('2026-12-26T19:00:00.000Z');
const COCHABAMBA = {
  location: 'Quillacollo',
  acceptedCities: ['Cochabamba'],
};
/** What the address asks for. */
const at = (pais?: string, lugar?: string): Where =>
  readWhere(pais, lugar).where;

describe('whereGroups', () => {
  const groupsOf = (
    jobs: Job[],
    where = ANYWHERE,
    { text = '', ver = '' } = {},
  ) =>
    whereGroups(jobs, { text, where, view: readView(ver) }, now).map(
      ({ title, options }) => [
        title,
        ...options.map(({ name, count }) => `${name} ${count}`),
      ],
    );

  const JOBS = [
    aJob(1, 90),
    aJob(2, 80, COCHABAMBA),
    aJob(3, 80, { location: '', acceptedCities: [], remote: true }),
    aJob(4, 80, abroad(['UY'])),
    aJob(5, 80, abroad(['PY'])),
    aJob(6, 80, abroad(['PE'], { title: 'Programador Java' })),
    aJob(7, 80, abroad(['CL', 'PE'], { region: 'latam' })),
    aJob(8, 80, abroad(['CO']), { status: 'applied' }),
    aJob(9, 80, forLatam('MX')),
  ];

  it('has every place with its jobs, in the order of the panel', () => {
    expect(groupsOf(JOBS)).toEqual([
      [null, 'Cualquier lugar 8', 'Todo lo remoto 6'],
      ['Bolivia', 'Toda Bolivia 3', 'Santa Cruz 1', 'Cochabamba 1', 'Remoto 1'],
      [
        'Otros países, remoto',
        'Todos estos países 5',
        'Chile 1',
        'Perú 2',
        // It has one, although he already applied to it.
        'Colombia 0',
        'Paraguay 1',
        'México 1',
        'Uruguay 1',
        'Remoto LATAM 2',
      ],
    ]);
  });

  it('counts what he will see with the other filters', () => {
    const [plain, bolivia, others] = groupsOf(JOBS, ANYWHERE, {
      text: 'java',
      ver: 'todas',
    });
    expect(plain).toEqual([null, 'Cualquier lugar 1', 'Todo lo remoto 1']);
    expect(bolivia).toContain('Toda Bolivia 0');
    expect(others).toContain('Perú 1');
    expect(groupsOf(JOBS, ANYWHERE, { ver: 'postuladas' })[2]).toContain(
      'Colombia 1',
    );
  });

  it('has in LATAM one of Bolivia that the AI read as remote', () => {
    const opening = { countries: ['BO', 'CO', 'PE'], remote: false };
    const withMode = (id: number, mode: string) =>
      aJob(id, 80, opening, {
        match: aMatch({
          workplace: { mode, fromBolivia: 'yes', evidence: '' },
        }),
      });
    const jobs = [withMode(1, 'remote'), withMode(2, 'hybrid')];
    const latam = { country: 'latam', place: null };
    expect(
      whereGroups(jobs, { text: '', where: latam, view: readView('') }, now)
        .flatMap(({ options }) => options)
        .find(({ name }) => name === 'Remoto LATAM')?.count,
    ).toBe(1);
    expect(
      filterJobs(jobs, { text: '', where: latam }).map((job) => job.opening.id),
    ).toEqual([1]);
  });

  it('leaves out what has no jobs', () => {
    expect(groupsOf([aJob(1, 90)])).toEqual([
      [null, 'Cualquier lugar 1'],
      ['Bolivia', 'Toda Bolivia 1', 'Santa Cruz 1'],
    ]);
    expect(groupsOf([])).toEqual([[null, 'Cualquier lugar 0']]);
  });

  it('keeps the chosen one, also without jobs', () => {
    const jobs = [aJob(1, 90)];
    expect(groupsOf(jobs, at('cl'))[2]).toEqual([
      'Otros países, remoto',
      'Chile 0',
    ]);
    expect(groupsOf(jobs, at('', 'cochabamba'))[1]).toContain('Cochabamba 0');
    expect(groupsOf(jobs, at('', 'remoto'))[0]).toContain('Todo lo remoto 0');
  });

  it('has a place with only closed jobs when he can see them', () => {
    const jobs = [
      aJob(1, 90),
      aJob(2, 90, { ...abroad(['CL']), status: 'closed' }),
    ];
    expect(groupsOf(jobs)).toHaveLength(2);
    expect(groupsOf(jobs, ANYWHERE, { ver: 'todas' })[2]).toContain('Chile 1');
  });

  it('does not offer a country that nobody knows', () => {
    expect(groupsOf([aJob(1, 90, abroad(['ZZ']))])[1]).toEqual([
      'Otros países, remoto',
      'Todos estos países 1',
    ]);
  });
});
