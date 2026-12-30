import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import { RegisterOpeningsUseCase } from '../../../openings/application/use-cases/register-openings.use-case.js';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { GREENHOUSE_COMPANIES } from './greenhouse-companies.js';
import { GreenhouseSource } from './greenhouse-source.js';

const ACCOUNT = 'duckworksmillworksolutions';
const LIST = `https://boards-api.greenhouse.io/v1/boards/${ACCOUNT}/jobs?content=true`;
const fixture = readSourceFixture('greenhouse/jobs.fixture.json');
const board = JSON.parse(fixture) as { jobs: [object, object] };
const COMPANY = { account: ACCOUNT, name: 'DuckWorks', country: 'BO' };

describe('GreenhouseSource', () => {
  let site: FakeSite;
  let source: GreenhouseSource;

  beforeEach(() => {
    site = new FakeSite().answer(LIST, fixture);
    source = new GreenhouseSource(COMPANY, { fetch: site.fetch });
  });

  /** The first job with some fields changed. */
  const publish = (changes: object) =>
    site.answer(
      LIST,
      JSON.stringify({
        jobs: [{ ...board.jobs[0], ...changes }],
        meta: { total: 1 },
      }),
    );

  it('makes each company its own source, with the page of its jobs', () => {
    expect(GREENHOUSE_COMPANIES).toEqual([
      COMPANY,
      expect.objectContaining({ account: 'encora10', name: 'Encora' }),
    ]);
    expect(source).toMatchObject({
      id: `greenhouse:${ACCOUNT}`,
      name: 'DuckWorks',
      url: `https://job-boards.greenhouse.io/${ACCOUNT}`,
      country: 'BO',
    });
  });

  it('returns normalized openings with one request', async () => {
    const openings = await source.fetchOpenings();
    expect(openings).toHaveLength(2);
    expect(openings[0]).toStrictEqual({
      sourceId: `greenhouse:${ACCOUNT}`,
      externalId: '4464170009',
      title: 'Full Stack Developer',
      company: 'DuckWorks Millwork Solutions',
      location: 'Santa cruz de la Sierra, Bolivia',
      country: 'BO',
      remote: false,
      description: [
        'Texto inventado & breve.',
        '',
        '- Primer requisito',
        '- Escribir a [email]',
      ].join('\n'),
      // The first time, and not the last change.
      postedAt: new Date('2026-10-22T17:44:33Z'),
      closesAt: null,
      url: `https://job-boards.greenhouse.io/${ACCOUNT}/jobs/4464170009`,
    });
    expect(site.visits).toEqual([LIST]);
  });

  it.each([
    ['Latin America', 'BO', true],
    ['Remote - Mexico', 'MX', true],
    ['Bogotá, Colombia', 'CO', false],
    ['Hybrid', 'BO', false],
  ])('reads the place "%s"', async (name, country, remote) => {
    publish({ location: { name } });
    expect(await source.fetchOpenings()).toMatchObject([
      { location: name, country, remote },
    ]);
  });

  describe('a company of several countries', () => {
    const ENCORA = GREENHOUSE_COMPANIES.find(
      ({ account }) => account === 'encora10',
    )!;
    const list = LIST.replace(ACCOUNT, 'encora10');

    const read = async (changes: object) => {
      site.answer(
        list,
        JSON.stringify({
          jobs: [{ ...board.jobs[0], ...changes }],
          meta: { total: 1 },
        }),
      );
      const encora = new GreenhouseSource(ENCORA, { fetch: site.fetch });
      const { added } = await new RegisterOpeningsUseCase(
        new InMemoryOpenings(),
      ).execute({
        sourceId: encora.id,
        openings: await encora.fetchOpenings(),
        now: new Date('2026-12-30T12:00:00Z'),
      });
      return added[0]!;
    };

    it('is a source without a country', () => {
      expect(new GreenhouseSource(ENCORA)).toMatchObject({
        id: 'greenhouse:encora10',
        name: 'Encora',
        url: 'https://job-boards.greenhouse.io/encora10',
        country: null,
      });
    });

    it.each([
      ['Peru', 'PE'],
      ['Colombia', 'CO'],
      ['Bolivia', 'BO'],
      ['Santa Cruz de la Sierra', 'BO'],
      ['Colombia; Peru', 'CO'],
      ['Peru; Bolivia', 'BO'],
      ['Singapore', 'SG'],
      ['Makati, Makati, Philippines', 'PH'],
      // They name no country.
      ['Kuala Lumpur', 'MY'],
      ['Bogotá', 'CO'],
      ['Chennai (OMR Road)', 'IN'],
      ['Scottsdale, AZ', 'US'],
      ['Latin America', 'US'],
      ['Ciudad Inventada', 'US'],
    ])('takes the country of "%s" from its place', async (name, country) => {
      expect(await read({ location: { name } })).toMatchObject({
        location: name,
        country,
      });
    });

    const ENGLISH =
      '&lt;p&gt;You will work with the team and own the platform with us.&lt;/p&gt;';
    const SPANISH =
      '&lt;p&gt;Vas a trabajar con el equipo y mejorar la plataforma en la nube.&lt;/p&gt;';
    const REMOTE = '&lt;p&gt;Mode: Remote.&lt;/p&gt;';

    it.each<[string, string, string, boolean]>([
      ['a remote one of Bolivia in English', 'Bolivia', ENGLISH + REMOTE, true],
      // Only a country says neither that it is remote nor in which city.
      ['one of Bolivia that is not said remote', 'Bolivia', ENGLISH, false],
      ['one of the region in Spanish', 'Latin America', SPANISH, true],
      ['one of the region in English', 'Latin America', ENGLISH, false],
      ['a remote one of Peru', 'Peru', SPANISH + REMOTE, false],
      ['one of an office abroad', 'Kuala Lumpur', SPANISH, false],
    ])('decides about %s', async (_case, name, content, acceptedPlace) => {
      expect(await read({ location: { name }, content })).toMatchObject({
        acceptedPlace,
      });
    });

    it.each([
      ['es', true],
      ['en', false],
      [undefined, true],
    ])(
      'uses the language %s of the site when the text is too short',
      async (language, acceptedPlace) => {
        const short = {
          location: { name: 'Latin America' },
          content: '&lt;p&gt;Java&lt;/p&gt;',
        };
        expect(await read({ ...short, language })).toMatchObject({
          acceptedPlace,
        });
      },
    );
  });

  it.each([null, undefined])(
    'does not take the last change for the date when it is %s',
    async (first_published) => {
      publish({ first_published, updated_at: '2026-12-10T16:56:09-04:00' });
      const [opening] = await source.fetchOpenings();
      expect(opening?.postedAt).toBeNull();
    },
  );

  it('returns an empty list when the company honestly has no jobs', async () => {
    site.answer(LIST, '{"jobs": [], "meta": {"total": 0}}');
    expect(await source.fetchOpenings()).toEqual([]);
  });

  it.each<[string, string | number | Error, RegExp]>([
    ['has an error status', 404, /HTTP 404/],
    ['cannot be reached', new Error('no network'), /no network/],
    ['is not JSON', '<html>ana@example.com', /not valid JSON/],
    ['has no jobs field', '{"meta": {"total": 0}}', /unexpected shape.*jobs/s],
    ['is short', fixture.replace('"total": 2', '"total": 3'), /2 of 3 jobs/],
    [
      'has a job without a text',
      fixture.replace('"content"', '"other"'),
      /content/,
    ],
  ])('fails when the list %s', async (_case, answer, reason) => {
    site.answer(LIST, answer);
    const error = await source
      .fetchOpenings()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(
      /^SourceReadError: greenhouse:\w+: the list /,
    );
    expect(String(error)).toMatch(reason);
    expect(String(error)).not.toContain('@');
  });
});
