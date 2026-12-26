import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { WORKABLE_COMPANIES } from './workable-companies.js';
import { WorkableSource } from './workable-source.js';

const LIST =
  'https://apply.workable.com/api/v1/widget/accounts/jalasoft?details=true';
const fixture = readSourceFixture('workable/jobs.fixture.json');
const account = JSON.parse(fixture) as { jobs: [object, object] };

describe('WorkableSource', () => {
  let site: FakeSite;
  let source: WorkableSource;

  beforeEach(() => {
    site = new FakeSite().answer(LIST, fixture);
    source = new WorkableSource(
      { account: 'jalasoft', country: 'BO' },
      { fetch: site.fetch },
    );
  });

  /** The first job with some fields changed. */
  const publish = (changes: object) =>
    site.answer(
      LIST,
      JSON.stringify({
        ...account,
        jobs: [{ ...account.jobs[0], ...changes }],
      }),
    );

  it('makes each company its own source', () => {
    expect(WORKABLE_COMPANIES).toEqual([
      { account: 'jalasoft', country: 'BO' },
    ]);
    expect(source.id).toBe('workable:jalasoft');
    expect(source.name).toBe('jalasoft.workable.com');
  });

  it('returns normalized openings with one request', async () => {
    const openings = await source.fetchOpenings();
    expect(openings).toHaveLength(2);
    expect(openings[1]).toStrictEqual({
      sourceId: 'workable:jalasoft',
      externalId: 'BC817A3967',
      title:
        'Data Engineer - GCP (BigQuery, Cloud Storage) and hands-on AI coding tool',
      company: 'Jalasoft',
      location: 'Bolivia',
      country: 'BO',
      remote: true,
      description: [
        'Texto inventado & breve.',
        '',
        'Requirements',
        '',
        '- Primer requisito',
        '- Escribir a [email]',
      ].join('\n'),
      postedAt: new Date('2026-12-08T04:00:00Z'),
      closesAt: null,
      url: 'https://apply.workable.com/j/BC817A3967',
    });
    expect(site.visits).toEqual([LIST]);
  });

  const bolivia = {
    country: 'Bolivia, Plurinational State of',
    countryCode: 'BO',
    city: 'Cochabamba',
  };
  const mexico = { country: 'Mexico', countryCode: 'MX', city: '' };

  it.each<[object[], string, string]>([
    [[bolivia], 'Cochabamba, Bolivia', 'BO'],
    [[mexico], 'Mexico', 'MX'],
    [[mexico, bolivia], 'Mexico / Cochabamba, Bolivia', 'BO'],
    [[mexico, { ...bolivia, hidden: true }], 'Mexico', 'MX'],
    [[], '', 'BO'],
    [[{ country: null, countryCode: null, city: null }], '', 'BO'],
  ])('reads the places %j', async (locations, location, country) => {
    publish({ locations, telecommuting: false });
    expect(await source.fetchOpenings()).toMatchObject([
      { location, country, remote: false },
    ]);
  });

  it('returns an empty list when the company honestly has no jobs', async () => {
    site.answer(LIST, JSON.stringify({ ...account, jobs: [] }));
    expect(await source.fetchOpenings()).toEqual([]);
  });

  it.each<[string, string | number | Error, RegExp]>([
    ['has an error status', 404, /HTTP 404/],
    ['cannot be reached', new Error('no network'), /no network/],
    ['is not JSON', '<html>ana@example.com', /not valid JSON/],
    ['has no jobs field', '{"name": "Jalasoft"}', /unexpected shape.*jobs/s],
    [
      'has a job without a date',
      fixture.replace('"published_on": "2026-12-08"', '"published_on": "ayer"'),
      /published_on/,
    ],
  ])('fails when the list %s', async (_case, answer, reason) => {
    site.answer(LIST, answer);
    const error = await source
      .fetchOpenings()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/workable:jalasoft: the list /);
    expect(String(error)).toMatch(reason);
    expect(String(error)).not.toContain('@');
  });
});
