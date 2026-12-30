import { describe, expect, it } from 'vitest';
import { abroad, aJob } from '../../../testing/openings';
import { emptyList } from './empty-list';
import { addressOf } from './filters';
import { readView } from './mark';
import type { Job } from './opening';
import { readWhere } from './where';

const now = new Date('2026-12-26T19:00:00.000Z');

describe('emptyList', () => {
  const emptyOf = (
    jobs: Job[],
    { q = '', pais = '', lugar = '', ver = '' } = {},
  ) => {
    const { title, why, ways } = emptyList(
      jobs,
      { text: q, where: readWhere(pais, lugar).where, view: readView(ver) },
      now,
    );
    return [
      title,
      why,
      ...ways.map(({ text, filters }) => {
        const { q: words, ...rest } = addressOf(filters);
        const address = new URLSearchParams(
          Object.entries({ q: words, ...rest }).filter(([, value]) => value),
        );
        return `${text} -> ${address.toString()}`;
      }),
    ];
  };

  it('offers the same country with another mark', () => {
    const jobs = [aJob(1, 90, abroad(['PE'])), aJob(2, 80, abroad(['PE']))];
    expect(emptyOf(jobs, { pais: 'pe', ver: 'postuladas' })).toEqual([
      'No hay vacantes de Perú en Postuladas',
      'Todavía no marcaste ninguna así, pero hay otras.',
      'Ver las 2 de Perú por decidir -> pais=pe',
    ]);
  });

  it('says that the ones that there are were decided', () => {
    const jobs = [
      aJob(1, 90),
      aJob(2, 80, abroad(['PY']), { status: 'applied' }),
    ];
    expect(emptyOf(jobs, { pais: 'py' })).toEqual([
      'No hay vacantes de Paraguay por decidir',
      'Las que hay ya las marcaste o cerraron.',
      'Ver la única de Paraguay -> pais=py&ver=todas',
      'Ver la única por decidir -> ',
    ]);
  });

  it('offers other words, or the same ones in other places', () => {
    const jobs = [
      aJob(1, 90, abroad(['CO'])),
      aJob(2, 80, { title: 'Programador Oracle' }),
    ];
    expect(emptyOf(jobs, { pais: 'co', q: ' Oracle ' })).toEqual([
      'No hay vacantes con «Oracle» de Colombia por decidir',
      'Esas palabras están en otros lugares.',
      'Ver la única de Colombia por decidir -> pais=co',
      'Ver la única con «Oracle» por decidir -> q=+Oracle+',
    ]);
    expect(emptyOf(jobs, { q: 'cobol' })).toEqual([
      'No hay vacantes con «cobol» por decidir',
      'Ningún puesto ni empresa tiene esas palabras.',
      'Ver las 2 por decidir -> ',
    ]);
  });

  it('knows the words that are elsewhere with another mark', () => {
    const oracle = aJob(
      2,
      80,
      { ...abroad(['PE']), title: 'Programador Oracle' },
      { status: 'applied' },
    );
    expect(
      emptyOf([aJob(1, 90, abroad(['CL'])), oracle], {
        pais: 'cl',
        q: 'Oracle',
      }),
    ).toEqual([
      'No hay vacantes con «Oracle» de Chile por decidir',
      'Esas palabras están en otros lugares.',
      'Ver la única de Chile por decidir -> pais=cl',
      'Ver la única con «Oracle» -> q=Oracle&ver=todas',
    ]);
    // Without any other one in that place.
    expect(emptyOf([oracle], { pais: 'cl', q: 'Oracle' })).toEqual([
      'No hay vacantes con «Oracle» de Chile por decidir',
      'Hay en otros lugares.',
      'Ver la única con «Oracle» -> q=Oracle&ver=todas',
    ]);
  });

  it('offers the rest of the country, and then every place', () => {
    const jobs = [aJob(1, 90), aJob(2, 80, abroad(['CL']))];
    expect(emptyOf(jobs, { lugar: 'cochabamba' })).toEqual([
      'No hay vacantes en Cochabamba por decidir',
      'Hay en otros lugares.',
      'Ver la única de Bolivia por decidir -> pais=bo',
      'Ver las 2 por decidir -> ',
    ]);
  });

  it('can always take the filters away', () => {
    const jobs = [aJob(1, 90)];
    expect(
      emptyOf(jobs, { pais: 'cl', q: 'cobol', ver: 'descartadas' }),
    ).toEqual([
      'No hay vacantes con «cobol» de Chile en Descartadas',
      'Con todo eso a la vez no aparece ninguna.',
      'Sacar los filtros -> ',
    ]);
  });

  it('is up to date, or has no marks yet, without other filters', () => {
    expect(emptyOf([aJob(1, 90, {}, { status: 'applied' })])).toEqual([
      'Estás al día',
      'No te queda ninguna por decidir.',
      'Ver la única -> ver=todas',
    ]);
    expect(emptyOf([aJob(1, 90)], { ver: 'postuladas' })).toEqual([
      'Todavía no hay ninguna',
      'Cuando marques una vacante así, la vas a encontrar acá.',
      'Ver la única por decidir -> ',
    ]);
  });
});
