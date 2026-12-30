import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import {
  type CollectedOpening,
  ReadStoppedError,
  SourceReadError,
} from '../../application/ports/job-source.port.js';
import { GetOnBrdSource } from './getonbrd-source.js';

interface FixtureJob {
  id: string;
  attributes: object;
  links: object;
}

const fixture = readSourceFixture('getonbrd/jobs.fixture.json');
const { data: jobs } = JSON.parse(fixture) as {
  data: [FixtureJob, FixtureJob, FixtureJob];
};
const [local, world, hybrid] = jobs;

const CATEGORIES = [
  'programming',
  'mobile-developer',
  'data-science-analytics',
  'sysadmin-devops-qa',
  'machine-learning-ai',
];
const EXPAND = encodeURIComponent(
  JSON.stringify([
    'company',
    'location_regions',
    'location_tenants',
    'location_cities',
    'seniority',
    'modality',
    'tags',
  ]),
);
const address = (category: string, page = 1) =>
  `https://www.getonbrd.com/api/v0/categories/${category}/jobs?per_page=100&page=${page}&expand=${EXPAND}`;
const PROGRAMMING = address('programming');

const answerOf = (data: object[], page = 1, total_pages = 1) =>
  JSON.stringify({ data, meta: { page, per_page: 100, total_pages } });
const named = (...pairs: [string, string][]) => ({
  data: pairs.map(([id, name]) => ({ id, type: 'x', attributes: { name } })),
});
/** As many copies of a job, each one with its own id. */
const copies = (count: number, from = 0) =>
  Array.from({ length: count }, (_, index) => ({
    ...local,
    id: `job-${from + index}`,
  }));

describe('GetOnBrdSource', () => {
  let site: FakeSite;
  let pauses: number[];
  let source: GetOnBrdSource;

  beforeEach(() => {
    site = new FakeSite();
    for (const category of CATEGORIES) {
      site.answer(address(category), answerOf([]));
    }
    site.answer(PROGRAMMING, fixture);
    pauses = [];
    source = new GetOnBrdSource({
      fetch: site.fetch,
      pause: (ms) => {
        pauses.push(ms);
        return Promise.resolve();
      },
    });
  });

  /** Reads one job with some of its fields changed. */
  const read = async (
    job: FixtureJob,
    changes: object = {},
  ): Promise<CollectedOpening> => {
    const changed = { ...job, attributes: { ...job.attributes, ...changes } };
    site.answer(PROGRAMMING, answerOf([changed]));
    const [opening] = await source.fetchOpenings();
    return opening!;
  };

  it('is a site of several countries', () => {
    expect(source).toMatchObject({
      id: 'getonbrd',
      name: 'getonbrd.com',
      country: null,
    });
  });

  it('reads the five categories, with a pause between two requests', async () => {
    expect(await source.fetchOpenings()).toHaveLength(3);
    expect(site.visits).toEqual(CATEGORIES.map((one) => address(one)));
    expect(pauses).toEqual([2000, 2000, 2000, 2000]);
  });

  it('returns normalized openings, with all that the AI has to know', async () => {
    const [opening] = await source.fetchOpenings();
    expect(opening).toStrictEqual({
      sourceId: 'getonbrd',
      externalId: 'desarrollador-java-empresa-inventada-remote-a1b2',
      title: 'Desarrollador(a) Java',
      company: 'Empresa Inventada',
      location: 'Remote',
      country: 'CL',
      acceptedFrom: ['BO', 'PE'],
      language: 'unknown',
      category: 'development',
      remote: true,
      description: [
        'Nivel: Semi Senior',
        'Jornada: Full time',
        'Modalidad: Remoto',
        'Países que acepta: Peru, Bolivia',
        'Salario: 2000 a 2800 USD por mes',
        'Etiquetas: Java, PostgreSQL',
        '',
        'Requisitos',
        'Texto inventado & breve.',
        '',
        '- Primer requisito',
        '- Escribir a [email]',
        '',
        'Funciones',
        'Una tarea inventada.',
        '',
        'Deseable',
        'Algo deseable.',
        '',
        'Beneficios',
        '- Un beneficio inventado',
      ].join('\n'),
      postedAt: new Date('2026-12-02T22:56:53Z'),
      closesAt: null,
      url: 'https://www.getonbrd.com/jobs/desarrollador-java-empresa-inventada-remote-a1b2',
    });
  });

  it('leaves out of the text what the job does not say', async () => {
    const { description } = await read(world, {
      seniority: { data: null },
      modality: { data: null },
    });
    expect(description).toBe(
      [
        'Modalidad: Remoto',
        'Países que acepta: todos',
        '',
        'Requisitos',
        'An invented text for the test.',
      ].join('\n'),
    );
  });

  it.each([
    [2000, 2000, 'Salario: 2000 USD por mes'],
    [2000, null, 'Salario: desde 2000 USD por mes'],
    [null, 2800, 'Salario: hasta 2800 USD por mes'],
  ])('says the salary from %s to %s', async (min_salary, max_salary, text) => {
    const { description } = await read(local, { min_salary, max_salary });
    expect(description.split('\n')).toContain(text);
  });

  describe('from where a remote job can be done', () => {
    const SOUTH = named(['south_america', 'Sudamérica']);
    const CENTRAL = named(['central_america', 'Centroamérica']);
    const NONE = named();

    it('is all the world when it is fully remote', async () => {
      expect(await read(world)).toMatchObject({
        remote: true,
        country: 'US',
        acceptedFrom: ['world'],
      });
    });

    it.each<[string, object, object, string[] | undefined]>([
      ['South America', SOUTH, NONE, ['latam']],
      [
        'South America and more',
        named(
          ['central_america', 'Centroamérica'],
          ['south_america', 'Sudamérica'],
        ),
        named(['mexico', 'Mexico']),
        ['latam'],
      ],
      ['one country', NONE, named(['chile', 'Chile']), ['CL']],
      [
        'countries in any language and order',
        NONE,
        named(
          ['peru', 'Perú'],
          ['brasil', 'Brazil'],
          ['united_states', 'United States'],
          ['dominican_republic', 'Dominican Republic'],
        ),
        ['BR', 'DO', 'PE', 'US'],
      ],
      [
        'a region without Bolivia and a country',
        CENTRAL,
        named(['mexico', 'Mexico']),
        ['BZ', 'CR', 'GT', 'HN', 'MX', 'NI', 'PA', 'SV'],
      ],
      // Never wrong: what nobody knows could have Bolivia.
      ['nothing', NONE, NONE, undefined],
      ['an unknown region', named(['andes', 'Andes']), NONE, undefined],
      [
        'an unknown one and a country',
        NONE,
        named(['chile', 'Chile'], ['narnia', 'Narnia']),
        undefined,
      ],
      [
        'an unknown one and Bolivia',
        NONE,
        named(['narnia', 'Narnia'], ['bolivia', 'Bolivia']),
        ['BO'],
      ],
    ])(
      'is by its data: %s',
      async (_case, location_regions, location_tenants, acceptedFrom) => {
        const opening = await read(local, {
          location_regions,
          location_tenants,
        });
        expect(opening.acceptedFrom).toEqual(acceptedFrom);
        expect(opening).toMatchObject({ remote: true, location: 'Remote' });
      },
    );

    it('is never Bolivia for Europe', async () => {
      const { acceptedFrom } = await read(local, {
        location_regions: named(['europe', 'Europe']),
        location_tenants: NONE,
      });
      expect(acceptedFrom).toContain('ES');
      expect(acceptedFrom).not.toContain('BO');
    });
  });

  describe('a job with an office', () => {
    const city = (name: string, country: string) => ({
      data: [{ id: '1', type: 'tenant_city', attributes: { name, country } }],
    });

    it('is in its cities, and only for their countries', async () => {
      expect(await read(hybrid)).toMatchObject({
        remote: false,
        location: 'Santiago, Chile / Lima, Peru',
        country: 'CL',
        acceptedFrom: ['CL', 'PE'],
      });
      const { description } = await read(hybrid);
      expect(description).toContain('Modalidad: Híbrido');
      expect(description).not.toContain('Países que acepta');
      const onSite = await read(hybrid, { remote_modality: 'no_remote' });
      expect(onSite).toMatchObject({
        remote: false,
        acceptedFrom: ['CL', 'PE'],
      });
      expect(onSite.description).toContain('Modalidad: Presencial');
    });

    it('is of Bolivia when one of them is, by the rule of the cities', async () => {
      const opening = await read(hybrid, {
        countries: ['Chile', 'Bolivia'],
        location_cities: city('Santa Cruz de la Sierra', 'Bolivia'),
      });
      expect(opening).toMatchObject({
        location: 'Santa Cruz de la Sierra, Bolivia',
        country: 'BO',
      });
      expect(opening.acceptedFrom).toBeUndefined();
    });

    it('has the countries as its place without a city', async () => {
      const opening = await read(hybrid, { location_cities: { data: [] } });
      expect(opening.location).toBe('Chile / Peru');
    });
  });

  it.each([
    ['es', 'es'],
    ['en', 'other'],
    ['pt', 'other'],
    ['lang_not_specified', 'unknown'],
  ])('tells the language %s as %s', async (lang, language) => {
    expect(await read(local, { lang })).toMatchObject({ language });
  });

  it.each([
    ['programming', 'development'],
    ['mobile-developer', 'development'],
    ['sysadmin-devops-qa', 'development'],
    ['data-science-analytics', 'data'],
    ['machine-learning-ai', 'data'],
  ])('gives the category %s as %s', async (category, expected) => {
    site
      .answer(PROGRAMMING, answerOf([]))
      .answer(address(category), answerOf([local]));
    expect(await source.fetchOpenings()).toMatchObject([
      { category: expected },
    ]);
  });

  it('gives the first category of a job that has two', async () => {
    site
      .answer(PROGRAMMING, answerOf([local]))
      .answer(address('machine-learning-ai'), answerOf([local]));
    expect(await source.fetchOpenings()).toMatchObject([
      { category: 'development' },
    ]);
  });

  it('reads every page, and once a job of two categories', async () => {
    site
      .answer(PROGRAMMING, answerOf(copies(100), 1, 2))
      .answer(address('programming', 2), answerOf(copies(5, 100), 2, 2))
      .answer(address('mobile-developer'), answerOf(copies(3)));
    expect(await source.fetchOpenings()).toHaveLength(105);
    expect(site.visits.slice(0, 3)).toEqual([
      PROGRAMMING,
      address('programming', 2),
      address('mobile-developer'),
    ]);
    expect(pauses).toHaveLength(5);
  });

  it('returns an empty list when no category has jobs', async () => {
    site.answer(PROGRAMMING, answerOf([]));
    expect(await source.fetchOpenings()).toEqual([]);
  });

  const failure = async () => {
    const error = await source
      .fetchOpenings()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).not.toContain('@');
    return String(error);
  };

  const withFields = (changes: object) =>
    answerOf([{ ...local, attributes: { ...local.attributes, ...changes } }]);

  it.each<[string, string | number | Error, RegExp]>([
    ['has an error status', 429, /HTTP 429/],
    ['cannot be reached', new Error('no network'), /no network/],
    ['is not JSON', '<html>ana@example.com', /not valid JSON/],
    ['has no jobs field', '{"meta": {}}', /unexpected shape.*data/s],
    ['is another page', answerOf([local], 2, 2), /page 2/],
    ['is short', answerOf(copies(99), 1, 2), /99 jobs/],
    ['repeats a job', answerOf([local, local]), /repeated/],
    [
      'does not have the names',
      withFields({ location_tenants: { data: [{ id: 1, type: 'x' }] } }),
      /location_tenants/,
    ],
    [
      'has another way of working',
      withFields({ remote_modality: 'other' }),
      /remote_modality/,
    ],
    ['has no date', withFields({ published_at: null }), /published_at/],
  ])('fails when a list %s', async (_case, answer, reason) => {
    site.answer(PROGRAMMING, answer);
    const error = await failure();
    expect(error).toMatch(/^SourceReadError: getonbrd: page 1 of programming /);
    expect(error).toMatch(reason);
  });

  it.each<[string, string | number, RegExp]>([
    ['fails', 500, /page 2 of programming answered HTTP 500/],
    ['is empty', answerOf([], 2, 2), /page 2 of programming has 0 jobs/],
    [
      'moved while it was read',
      answerOf(copies(5, 99), 2, 2),
      /page 2 of programming has repeated jobs/,
    ],
    [
      'says another number of pages',
      answerOf(copies(5, 100), 2, 3),
      /page 2 of programming .*3 pages/,
    ],
  ])('fails when the last page %s', async (_case, answer, reason) => {
    site
      .answer(PROGRAMMING, answerOf(copies(100), 1, 2))
      .answer(address('programming', 2), answer);
    expect(await failure()).toMatch(reason);
  });

  it('fails when only the last category does', async () => {
    site.answer(address('machine-learning-ai'), 503);
    expect(await failure()).toMatch(/machine-learning-ai answered HTTP 503/);
  });

  it('ends at once when the app stops', async () => {
    const stop = new AbortController();
    source = new GetOnBrdSource({
      fetch: site.fetch,
      pause: () => {
        stop.abort();
        return Promise.reject(new Error('aborted'));
      },
    });
    await expect(source.fetchOpenings(stop.signal)).rejects.toBeInstanceOf(
      ReadStoppedError,
    );
    expect(site.visits).toEqual([PROGRAMMING]);
  });
});
