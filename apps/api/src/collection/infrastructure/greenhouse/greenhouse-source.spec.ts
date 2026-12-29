import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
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
    expect(GREENHOUSE_COMPANIES).toEqual([COMPANY]);
    expect(source).toMatchObject({
      id: `greenhouse:${ACCOUNT}`,
      name: 'DuckWorks',
      url: `https://job-boards.greenhouse.io/${ACCOUNT}`,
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
