import { describe, expect, it } from 'vitest';
import { aRun, aSource } from '../../../testing/sources';
import type { Source } from './source';
import {
  addressOf,
  countryName,
  countryOptions,
  countViews,
  emptySites,
  filterSites,
  readFilters,
  type Site,
} from './source-filters';

const site = (
  name: string,
  fits: number | null,
  changes: Partial<Source> = {},
): Site => ({
  source: aSource({ id: name, name, ...changes }),
  counts: fits === null ? null : { software: fits, fits },
});

const failingSince = '2026-12-26T15:00:00.000Z';
const unread = { lastRun: aRun({ status: 'failed', found: 0 }) } as const;
const SITES = [
  site('banco.example', 2),
  site('Compañía Ágil', 0),
  site('caida.example', 1, { failingSince }),
  site('apagada.example', 3, { enabled: false, failingSince }),
  site('dudosa.example', 0, unread),
  site('global.example', 1, { country: null }),
];
const UNKNOWN = SITES.map(({ source }) => ({ source, counts: null }));

const asked = ({ q = '', pais = '', ver = '' } = {}) =>
  readFilters(q, pais, ver);
const namesOf = (
  address: Parameters<typeof asked>[0],
  sites: readonly Site[] = SITES,
) => filterSites(sites, asked(address)).map(({ source }) => source.name);

describe('readFilters', () => {
  it.each([
    [{}, '', null, 'todas'],
    [{ q: 'uno', pais: 'bo', ver: 'apagadas' }, 'uno', 'bo', 'apagadas'],
    [{ pais: 'otros', ver: 'para-vos' }, '', 'otros', 'para-vos'],
    [{ pais: 'CL', ver: 'todas' }, '', 'cl', 'todas'],
    // Not known, so it is as if it was not there.
    [{ pais: 'latam', ver: 'postuladas' }, '', null, 'todas'],
    [{ pais: 'zz', ver: 'constructor' }, '', null, 'todas'],
  ])('reads %j', (address, text, country, view) => {
    const filters = asked(address);
    expect({ ...filters, view: filters.view.value }).toEqual({
      text,
      country,
      view,
    });
  });

  it('is not broken by what is not there or is twice', () => {
    expect(readFilters(undefined, undefined, undefined)).toEqual(asked());
    const twice = ['cl', 'pe'] as unknown as string;
    expect(readFilters(twice, twice, twice)).toEqual(asked({ q: 'cl,pe' }));
  });

  it.each([
    { q: '', pais: '', ver: '' },
    { q: 'uno', pais: 'cl', ver: 'con-problemas' },
  ])('goes back to the address %j', (address) => {
    expect(addressOf(asked(address))).toEqual(address);
  });
});

describe('filterSites', () => {
  it.each([
    [{}, SITES.map(({ source }) => source.name)],
    [{ q: 'compania agil' }, ['Compañía Ágil']],
    [{ q: ' ÁGIL  comp ' }, ['Compañía Ágil']],
    [{ q: 'nada' }, []],
    [{ pais: 'otros' }, ['global.example']],
    [{ pais: 'cl' }, []],
    // One that is off is in no other mark, whatever it has.
    [{ ver: 'para-vos' }, ['banco.example', 'caida.example', 'global.example']],
    // The number of one that could not be read is not a zero.
    [{ ver: 'ninguna-para-vos' }, ['Compañía Ágil']],
    [{ ver: 'con-problemas' }, ['caida.example']],
    [{ ver: 'apagadas' }, ['apagada.example']],
    [
      { q: 'example', pais: 'bo', ver: 'para-vos' },
      ['banco.example', 'caida.example'],
    ],
  ])('with %j has %j', (address, names) => {
    expect(namesOf(address)).toEqual(names);
  });

  it('finds a country that a site has', () => {
    const chilean = site('chile.example', 0, { country: 'CL' });
    expect(namesOf({ pais: 'cl' }, [...SITES, chilean])).toEqual([
      'chile.example',
    ]);
    expect(namesOf({ pais: 'otros' }, [...SITES, chilean])).toEqual([
      'global.example',
      'chile.example',
    ]);
  });

  it('has none of the two of his jobs while they are not known', () => {
    expect(namesOf({ ver: 'para-vos' }, UNKNOWN)).toEqual([]);
    expect(namesOf({ ver: 'ninguna-para-vos' }, UNKNOWN)).toEqual([]);
    expect(namesOf({ ver: 'apagadas' }, UNKNOWN)).toEqual(['apagada.example']);
  });
});

describe('countViews', () => {
  const countsOf = (
    address: Parameters<typeof asked>[0],
    sites: readonly Site[] = SITES,
  ) =>
    countViews(sites, asked(address)).map(({ name, count }) => [name, count]);

  it('counts each mark', () => {
    expect(countsOf({})).toEqual([
      ['Todas', 6],
      ['Para vos', 3],
      ['Ninguna para vos', 1],
      ['Con problemas', 1],
      ['Apagadas', 1],
    ]);
  });

  it('follows the other filters, and not the mark', () => {
    expect(
      countsOf({ q: 'example', pais: 'bo', ver: 'apagadas' }).map(
        ([, count]) => count,
      ),
    ).toEqual([4, 2, 0, 1, 1]);
  });

  it('has no number for the jobs that are not known', () => {
    expect(countsOf({}, UNKNOWN).map(([, count]) => count)).toEqual([
      6,
      null,
      null,
      1,
      1,
    ]);
  });
});

describe('countryOptions', () => {
  const optionsOf = (
    address: Parameters<typeof asked>[0],
    sites: readonly Site[] = SITES,
  ) =>
    countryOptions(sites, asked(address)).map(
      ({ id, name, count }) => `${id} ${name} ${count}`,
    );

  it('has only the ones for all when no site has another country', () => {
    expect(optionsOf({})).toEqual([
      ' Cualquier país 6',
      'bo Bolivia 5',
      'otros Otros países 1',
    ]);
  });

  it('has the countries of the sites by their name, and the chosen one', () => {
    const sites = [
      ...SITES,
      site('uno.example', 0, { country: 'UY' }),
      site('dos.example', 0, { country: 'AR' }),
      site('tres.example', 0, { country: 'UY' }),
      site('cuatro.example', 0, { country: 'ZZ' }),
    ];
    expect(optionsOf({ pais: 'cl' }, sites)).toEqual([
      ' Cualquier país 10',
      'bo Bolivia 5',
      'otros Otros países 5',
      'ar Argentina 1',
      'cl Chile 0',
      'uy Uruguay 2',
    ]);
  });

  it('counts what he will see with the other filters', () => {
    expect(optionsOf({ q: 'example', pais: 'bo', ver: 'para-vos' })).toEqual([
      ' Cualquier país 3',
      'bo Bolivia 2',
      'otros Otros países 1',
    ]);
  });

  it('has no number when it depends on the jobs that are not known', () => {
    expect(optionsOf({ ver: 'para-vos' }, UNKNOWN)[0]).toBe(
      ' Cualquier país null',
    );
    expect(optionsOf({ ver: 'apagadas' }, UNKNOWN)[0]).toBe(
      ' Cualquier país 1',
    );
  });

  it.each([
    [null, 'Cualquier país'],
    ['bo', 'Bolivia'],
    ['otros', 'Otros países'],
    ['cl', 'Chile'],
  ])('the name of %s is "%s"', (country, name) => {
    expect(countryName(country)).toBe(name);
  });
});

describe('emptySites', () => {
  const good = [site('uno.example', 1), site('dos.example', 2)];
  const none = [site('uno.example', 0), site('dos.example', 0)];

  it.each([
    [
      { q: ' nada ' },
      good,
      'No hay fuentes con «nada»',
      'Ningún sitio tiene ese nombre.',
    ],
    [
      { pais: 'cl' },
      good,
      'No hay fuentes de Chile',
      'Todavía no leemos ningún sitio de ahí.',
    ],
    [
      { pais: 'otros' },
      good,
      'No hay fuentes de otros países',
      'Todavía no leemos ningún sitio de ahí.',
    ],
    [
      { ver: 'con-problemas' },
      good,
      'No hay fuentes con problemas',
      'Ninguna de las prendidas está caída.',
    ],
    [
      { ver: 'apagadas' },
      good,
      'No hay fuentes apagadas',
      'Las tenés todas prendidas.',
    ],
    [
      { ver: 'para-vos' },
      none,
      'No hay fuentes con vacantes para vos',
      'Por ahora ninguna de sus vacantes encaja con tu CV.',
    ],
    [
      { ver: 'ninguna-para-vos' },
      good,
      'No hay fuentes sin vacantes para vos',
      'Todas las prendidas tienen alguna que encaja con tu CV.',
    ],
    [
      { q: 'banco', pais: 'otros', ver: 'para-vos' },
      SITES,
      'No hay fuentes con vacantes para vos de otros países con «banco»',
      'Con todo eso a la vez no aparece ninguna.',
    ],
  ])('says why with %j', (address, sites, title, why) => {
    expect(filterSites(sites, asked(address))).toEqual([]);
    expect(emptySites(sites, asked(address))).toEqual({ title, why });
  });

  it.each(['para-vos', 'ninguna-para-vos'])(
    'does not take one that could not be read for a zero with %s',
    (ver) => {
      const sites = [site('uno.example', 0, unread)];
      expect(emptySites(sites, asked({ ver })).why).toBe(
        'De las que no se pudieron leer no lo sabemos.',
      );
    },
  );

  it('does not speak of the ones that are on when all are off', () => {
    const sites = [site('uno.example', 1, { enabled: false })];
    for (const ver of ['para-vos', 'ninguna-para-vos', 'con-problemas']) {
      expect(emptySites(sites, asked({ ver })).why).toBe(
        'Las tenés todas apagadas.',
      );
    }
  });
});
