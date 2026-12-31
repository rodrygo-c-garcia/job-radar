import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import { InMemorySourceRuns } from '../../../../test/support/in-memory-source-runs.js';
import { InMemorySourceSettings } from '../../../../test/support/in-memory-source-settings.js';
import { CountOpenOpeningsUseCase } from '../../../openings/application/use-cases/count-open-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../../../openings/application/use-cases/register-openings.use-case.js';
import {
  type CollectedOpening,
  ReadStoppedError,
  SourceReadError,
} from '../../application/ports/job-source.port.js';
import { CollectSourceUseCase } from '../../application/use-cases/collect-source.use-case.js';
import { HimalayasSource } from './himalayas-source.js';

interface FixtureJob {
  guid: string;
  [field: string]: unknown;
}

const fixture = readSourceFixture('himalayas/jobs.fixture.json');
const { jobs } = JSON.parse(fixture) as {
  jobs: [FixtureJob, FixtureJob, FixtureJob];
};
const [ofSeveral, worldwide] = jobs;

const address = (page = 1) =>
  `https://himalayas.app/jobs/api/search?country=BO&languages=es&ai_training=hide&sort=nameAToZ&page=${page}`;
const answerOf = (list: object[], page = 1, totalCount = list.length) =>
  JSON.stringify({
    offset: (page - 1) * 20,
    limit: 20,
    totalCount,
    jobs: list,
  });
/** As many copies of a job, each one with its own id. */
const copies = (count: number, from = 0) =>
  Array.from({ length: count }, (_, index) => ({
    ...ofSeveral,
    guid: `job-${from + index}`,
  }));

const SOUTH_AMERICA = [
  'Argentina',
  'Bolivia',
  'Brazil',
  'Chile',
  'Colombia',
  'Ecuador',
  'Falkland Islands (Malvinas)',
  'French Guiana',
  'Guyana',
  'Paraguay',
  'Peru',
  'Suriname',
  'Uruguay',
  'Venezuela',
];

describe('HimalayasSource', () => {
  let site: FakeSite;
  let pauses: number[];
  let now: Date;
  let source: HimalayasSource;

  beforeEach(() => {
    site = new FakeSite()
      .answer(address(), fixture)
      .answer(address(2), answerOf([], 2, 3));
    pauses = [];
    now = new Date('2026-12-30T12:00:00Z');
    source = new HimalayasSource(
      { now: () => now },
      {
        fetch: site.fetch,
        pause: (ms) => {
          pauses.push(ms);
          return Promise.resolve();
        },
      },
    );
  });

  /** The answers of a list of one page. */
  const publish = (...list: object[]) => {
    site
      .answer(address(), answerOf(list))
      .answer(address(2), answerOf([], 2, list.length));
  };
  /** Reads one job with some of its fields changed. */
  const read = async (changes: object = {}): Promise<CollectedOpening> => {
    publish({ ...ofSeveral, ...changes });
    const [opening] = await source.fetchOpenings();
    return opening!;
  };

  it('is a site of several countries', () => {
    expect(source).toMatchObject({
      id: 'himalayas',
      name: 'himalayas.app',
      country: null,
    });
  });

  it('returns normalized openings, with all that the AI has to know', async () => {
    const openings = await source.fetchOpenings();
    expect(openings).toHaveLength(3);
    expect(openings[0]).toStrictEqual({
      sourceId: 'himalayas',
      externalId:
        'https://himalayas.app/companies/empresa-inventada/jobs/desarrollador-java-semi-senior',
      title: 'Desarrollador Java Semi Senior',
      company: 'Empresa Inventada',
      location: 'Remote',
      country: 'CL',
      acceptedFrom: ['BO', 'CL', 'PE'],
      language: 'unknown',
      remote: true,
      description: [
        'Nivel: Mid-level, Senior',
        'Contrato: Contractor',
        'Modalidad: Remoto',
        'Salario: 1700 a 3000 USD por mes',
        'Países que acepta: Bolivia, Chile, Peru',
        '',
        'Texto inventado & breve.',
        '',
        '- Primer requisito',
        '- Escribir a [email]',
        '',
        'Originally posted on Himalayas',
      ].join('\n'),
      // Its dates are the last update and the end of the listing.
      postedAt: null,
      closesAt: null,
      // Its terms ask for this link as it comes.
      url: 'https://himalayas.app/companies/empresa-inventada/jobs/desarrollador-java-semi-senior?utm_source=api',
    });
  });

  it('leaves out of the text what the job does not say', async () => {
    const [, opening] = await source.fetchOpenings();
    expect(opening?.description).toBe(
      [
        'Contrato: Full Time',
        'Modalidad: Remoto',
        'Países que acepta: todos',
        '',
        'An invented text for the test.',
      ].join('\n'),
    );
  });

  it.each([
    [45, 45, 'USD', 'hourly', '45 USD por hora'],
    [300, null, 'USD', 'weekly', 'desde 300 USD por semana'],
    [null, 900, 'EUR', 'fortnightly', 'hasta 900 EUR por quincena'],
    [65000, 75000, 'USD', 'annual', '65000 a 75000 USD por año'],
    // A new period is not a reason to lose the job.
    [10, 20, 'USD', 'daily', '10 a 20 USD daily'],
  ])(
    'says a salary from %s to %s %s %s',
    async (minSalary, maxSalary, currency, salaryPeriod, text) => {
      const { description } = await read({
        minSalary,
        maxSalary,
        currency,
        salaryPeriod,
      });
      expect(description.split('\n')).toContain(`Salario: ${text}`);
    },
  );

  it('does not change with the order of its data', async () => {
    const one = await read();
    expect(
      await read({
        seniority: ['Mid-level', 'Senior'],
        locationRestrictions: ['Chile', 'Peru', 'Bolivia'],
        pubDate: 1796900000,
      }),
    ).toEqual(one);
  });

  describe('who it accepts', () => {
    it.each<[string, string[], string, string[] | undefined]>([
      ['only Bolivia', ['Bolivia'], 'BO', ['BO']],
      // Never of Bolivia because it accepts it.
      ['two countries', ['Bolivia', 'Colombia'], 'CO', ['BO', 'CO']],
      ['all the world', [], 'ZZ', ['world']],
      ['all the region', SOUTH_AMERICA, 'ZZ', ['latam']],
      ['other countries', ['Peru', 'Chile'], 'CL', ['CL', 'PE']],
      // It could have Bolivia.
      ['one that nobody knows', ['Narnia'], 'ZZ', undefined],
      // So it is not only of Bolivia.
      ['Bolivia and an unknown one', ['Bolivia', 'Narnia'], 'ZZ', ['BO', 'ZZ']],
    ])(
      'is by its data: %s',
      async (_case, locationRestrictions, country, acceptedFrom) => {
        const opening = await read({ locationRestrictions });
        expect(opening).toMatchObject({
          country,
          location: 'Remote',
          remote: true,
        });
        expect(opening.acceptedFrom).toEqual(acceptedFrom);
      },
    );
  });

  it('leaves out the companies that are read directly', async () => {
    const slugs = ['rekluti', 'rimutee', 'joinready', 'jalasoft'];
    publish(
      ...slugs.map((companySlug) => ({
        ...ofSeveral,
        guid: companySlug,
        companySlug,
      })),
      worldwide,
    );
    expect(await source.fetchOpenings()).toMatchObject([
      { title: 'Back-end Engineer' },
    ]);
  });

  it('leaves out a job whose listing ended', async () => {
    now = new Date('2027-02-07T16:52:49Z');
    expect(await source.fetchOpenings()).toHaveLength(3);
    now = new Date('2027-02-07T16:52:50Z');
    expect(await source.fetchOpenings()).toEqual([]);
  });

  it('is stored only for him in Spanish, and closed when it is not listed', async () => {
    const openings = new InMemoryOpenings();
    const collect = new CollectSourceUseCase(
      new RegisterOpeningsUseCase(openings),
      new CountOpenOpeningsUseCase(openings),
      new InMemorySourceRuns(),
      new InMemorySourceSettings(),
      () => now,
    );
    const description = 'You will work with the team and own the platform.';
    publish(
      { ...ofSeveral, guid: 'es' },
      { ...ofSeveral, guid: 'en', description },
      // The category of the site also has jobs that build nothing.
      { ...ofSeveral, guid: 'sap', title: 'Consultor Funcional SAP' },
    );
    await collect.execute(source);
    expect(openings.all()).toMatchObject([
      { externalId: 'es', acceptedPlace: true, topic: 'development' },
      { externalId: 'en', acceptedPlace: false },
      { externalId: 'sap', acceptedPlace: true, topic: 'other' },
    ]);
    publish({ ...ofSeveral, guid: 'en', description });
    const { run } = await collect.execute(source);
    expect(run).toMatchObject({ status: 'ok', closed: 2 });
    site.answer(address(), 503);
    const { run: failed } = await collect.execute(source);
    expect(failed).toMatchObject({ status: 'failed', closed: 0 });
  });

  it('reads until a page has no jobs, with a pause between two requests', async () => {
    site
      .answer(address(), answerOf(copies(20), 1, 40))
      // A short page is not the last one.
      .answer(address(2), answerOf(copies(3, 20), 2, 40))
      .answer(address(3), answerOf(copies(9, 23), 3, 40))
      .answer(address(4), answerOf([], 4, 40));
    expect(await source.fetchOpenings()).toHaveLength(32);
    expect(site.visits).toEqual([1, 2, 3, 4].map(address));
    expect(pauses).toEqual([2000, 2000, 2000]);
  });

  it('has once a job that moved to the next page', async () => {
    site
      .answer(address(), answerOf(copies(20), 1, 25))
      .answer(address(2), answerOf(copies(6, 19), 2, 25))
      .answer(address(3), answerOf([], 3, 25));
    const ids = (await source.fetchOpenings()).map((one) => one.externalId);
    expect(ids).toEqual(copies(25).map(({ guid }) => guid));
  });

  it('returns an empty list when the site says that it has no jobs', async () => {
    publish();
    expect(await source.fetchOpenings()).toEqual([]);
    expect(site.visits).toEqual([address()]);
  });

  const failure = async () => {
    const error = await source
      .fetchOpenings()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).not.toContain('@');
    return String(error);
  };

  it.each<[string, string | number | Error, RegExp]>([
    ['has an error status', 521, /HTTP 521/],
    ['cannot be reached', new Error('no network'), /no network/],
    ['is not JSON', '<html>ana@example.com', /not valid JSON/],
    ['has no jobs field', '{"ok": false}', /unexpected shape.*jobs/s],
    ['has no jobs and says that there are', answerOf([], 1, 5), /0 of about 5/],
    ['is another page', answerOf([ofSeveral], 3), /starts at the job 40/],
    [
      'has a link that is not of the site',
      answerOf([{ ...ofSeveral, applicationLink: 'https://otro.example/1' }]),
      /applicationLink/,
    ],
    [
      'does not say who it accepts',
      answerOf([{ ...ofSeveral, locationRestrictions: null }]),
      /locationRestrictions/,
    ],
    [
      'does not say until when it is listed',
      answerOf([{ ...ofSeveral, expiryDate: null }]),
      /expiryDate/,
    ],
  ])('fails when the first page %s', async (_case, answer, reason) => {
    site.answer(address(), answer);
    const error = await failure();
    expect(error).toMatch(/^SourceReadError: himalayas: page 1 /);
    expect(error).toMatch(reason);
  });

  it.each<[string, string | number, RegExp]>([
    ['fails', 503, /page 2 answered HTTP 503/],
    ['is empty too soon', answerOf([], 2, 40), /page 2 .*20 of about 40/],
  ])('fails when a later page %s', async (_case, answer, reason) => {
    site
      .answer(address(), answerOf(copies(20), 1, 40))
      .answer(address(2), answer);
    expect(await failure()).toMatch(reason);
  });

  it('fails when the list does not end', async () => {
    for (let page = 1; page <= 61; page++) {
      site.answer(address(page), answerOf(copies(20, page * 20), page, 567));
    }
    expect(await failure()).toMatch(/more than 60 pages/);
    expect(site.visits).toHaveLength(60);
  });

  it('ends at once when the app stops', async () => {
    const stop = new AbortController();
    source = new HimalayasSource(
      { now: () => now },
      {
        fetch: site.fetch,
        pause: () => {
          stop.abort();
          return Promise.reject(new Error('aborted'));
        },
      },
    );
    await expect(source.fetchOpenings(stop.signal)).rejects.toBeInstanceOf(
      ReadStoppedError,
    );
    expect(site.visits).toEqual([address()]);
  });
});
