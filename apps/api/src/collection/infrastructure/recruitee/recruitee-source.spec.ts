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
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { CollectSourceUseCase } from '../../application/use-cases/collect-source.use-case.js';
import { RECRUITEE_COMPANIES } from './recruitee-companies.js';
import { RecruiteeSource } from './recruitee-source.js';

const LIST = 'https://joinready.recruitee.com/api/offers/';
const fixture = readSourceFixture('recruitee/offers.fixture.json');
const { offers } = JSON.parse(fixture) as { offers: [object, object] };
const [remote, hybrid] = offers;

const place = (city: string | null, country: string, country_code: string) => ({
  city,
  country,
  country_code,
});
const CHILE = place('Santiago', 'Chile', 'CL');
const PERU = place('Lima', 'Peru', 'PE');
const BOLIVIA = place('Cochabamba', 'Bolivia', 'BO');

describe('RecruiteeSource', () => {
  let site: FakeSite;
  let source: RecruiteeSource;

  beforeEach(() => {
    site = new FakeSite().answer(LIST, fixture);
    source = new RecruiteeSource(
      { account: 'joinready', country: null },
      { fetch: site.fetch },
    );
  });

  /** Reads an offer with some of its fields changed. */
  const read = async (offer: object, changes: object = {}) => {
    site.answer(LIST, JSON.stringify({ offers: [{ ...offer, ...changes }] }));
    const [opening] = await source.fetchOpenings();
    return opening!;
  };

  it('makes each company its own source', () => {
    expect(RECRUITEE_COMPANIES).toEqual([
      { account: 'joinready', country: null },
      { account: 'easyapplyrekluti', country: null, namesEveryCountry: true },
    ]);
    expect(source).toMatchObject({
      id: 'recruitee:joinready',
      name: 'joinready.recruitee.com',
      country: null,
    });
  });

  it('returns normalized openings with one request', async () => {
    const openings = await source.fetchOpenings();
    expect(openings).toHaveLength(2);
    expect(openings[0]).toStrictEqual({
      sourceId: 'recruitee:joinready',
      externalId: '2700001',
      title: 'Desarrollador Java Semi Senior',
      company: 'Empresa Inventada',
      location: 'Remote',
      country: 'CO',
      acceptedFrom: undefined,
      language: 'unknown',
      remote: true,
      description: [
        'Modalidad: Remoto',
        'Lugares del aviso: bogota, Colombia / Lima, Peru',
        '',
        'Texto inventado & breve.',
        '',
        '- Primer requisito',
        '- Escribir a [email]',
        '',
        'Ubicación: 100% remoto LATAM',
      ].join('\n'),
      postedAt: new Date('2026-12-02T15:03:16Z'),
      closesAt: null,
      url: 'https://joinready.recruitee.com/o/desarrollador-java-semi-senior',
    });
    expect(site.visits).toEqual([LIST]);
  });

  it('never keeps the address where the candidates write', async () => {
    expect(fixture).toContain('mailbox_email');
    expect(JSON.stringify(await source.fetchOpenings())).not.toContain('@');
  });

  it('does not take the places of a remote job for the only ones', async () => {
    const { acceptedFrom, location } = await read(remote, {
      country_code: 'CL',
      locations: [CHILE],
    });
    expect(acceptedFrom).toBeUndefined();
    expect(location).toBe('Remote');
  });

  it('says that a remote job accepts Bolivia when it is one of them', async () => {
    expect(
      await read(remote, { country_code: 'PE', locations: [PERU, BOLIVIA] }),
    ).toMatchObject({ country: 'PE', acceptedFrom: ['BO', 'PE'] });
  });

  it('believes the places of a company that names every country', async () => {
    source = new RecruiteeSource(
      { account: 'joinready', country: null, namesEveryCountry: true },
      { fetch: site.fetch },
    );
    const unknown = { city: null, country: 'Narnia', country_code: null };
    const inChile = { country_code: 'CL', locations: [CHILE] };
    expect(await read(remote, inChile)).toMatchObject({
      country: 'CL',
      acceptedFrom: ['CL'],
    });
    expect(
      (await read(remote, { ...inChile, locations: [CHILE, unknown] }))
        .acceptedFrom,
    ).toBeUndefined();
    expect(
      await read(remote, { country_code: 'PE', locations: [PERU, BOLIVIA] }),
    ).toMatchObject({ country: 'PE', acceptedFrom: ['BO', 'PE'] });
  });

  it.each([
    ['another country', 'Peru', ['BO', 'PE']],
    // Its name says that there is another one, and not which one.
    ['a country that nobody knows', 'Narnia', ['BO', 'ZZ']],
  ])(
    'is not only of Bolivia with %s without its code',
    async (_case, country, accepted) => {
      const unknown = { city: null, country, country_code: null };
      const offer = {
        ...remote,
        country_code: 'BO',
        description: 'You will work with the team and own the platform.',
        requirements: '',
      };
      const locations = [BOLIVIA, unknown];
      const offers = [
        { ...offer, id: 1, locations },
        { ...offer, id: 2, locations: [BOLIVIA] },
      ];
      site.answer(LIST, JSON.stringify({ offers }));
      const openings = new InMemoryOpenings();
      await new CollectSourceUseCase(
        new RegisterOpeningsUseCase(openings),
        new CountOpenOpeningsUseCase(openings),
        new InMemorySourceRuns(),
        new InMemorySourceSettings(),
        () => new Date('2026-12-26T12:00:00Z'),
      ).execute(source);
      // In English, so only the one of Bolivia is for him.
      expect(openings.all()).toMatchObject([
        { country: 'BO', acceptedFrom: accepted, acceptedPlace: false },
        { country: 'BO', acceptedFrom: ['BO'], acceptedPlace: true },
      ]);
    },
  );

  it.each([
    ['hybrid', { hybrid: true, on_site: false }, 'Híbrido'],
    ['on site', { hybrid: false, on_site: true }, 'Presencial'],
  ])('is only for its places when it is %s', async (_case, mode, text) => {
    const opening = await read(hybrid, { ...mode, locations: [CHILE, PERU] });
    expect(opening).toMatchObject({
      remote: false,
      location: 'Santiago, Chile / Lima, Peru',
      country: 'CL',
      acceptedFrom: ['CL', 'PE'],
    });
    expect(opening.description.split('\n')[0]).toBe(`Modalidad: ${text}`);
  });

  it('leaves an office in Bolivia to the rule of the cities', async () => {
    const opening = await read(hybrid, { locations: [CHILE, BOLIVIA] });
    expect(opening).toMatchObject({
      country: 'BO',
      location: 'Santiago, Chile / Cochabamba, Bolivia',
    });
    expect(opening.acceptedFrom).toBeUndefined();
  });

  it('does not say who is accepted when an office has no country', async () => {
    const unknown = { city: 'Narnia', country: null, country_code: null };
    const opening = await read(hybrid, { locations: [CHILE, unknown] });
    expect(opening).toMatchObject({ location: 'Santiago, Chile / Narnia' });
    expect(opening.acceptedFrom).toBeUndefined();
  });

  it.each([
    ['2026-12-31 15:00:00 UTC', '2026-12-31T15:00:00Z'],
    ['2026-12-31T15:00:00Z', '2026-12-31T15:00:00Z'],
    // A day is whole, in Bolivia.
    ['2026-12-31', '2027-01-01T03:59:59Z'],
  ])('reads the closing date %s', async (close_at, date) => {
    expect((await read(remote, { close_at })).closesAt).toEqual(new Date(date));
  });

  it('asks for Spanish only in a company of several countries', async () => {
    source = new RecruiteeSource(
      { account: 'joinready', country: 'BO' },
      { fetch: site.fetch },
    );
    expect(source.country).toBe('BO');
    expect((await read(remote)).language).toBeUndefined();
  });

  it('leaves out an offer that is not published', async () => {
    site.answer(
      LIST,
      JSON.stringify({ offers: [remote, { ...hybrid, status: 'closed' }] }),
    );
    expect(await source.fetchOpenings()).toHaveLength(1);
  });

  it('returns an empty list when the company honestly has no jobs', async () => {
    site.answer(LIST, '{"offers": []}');
    expect(await source.fetchOpenings()).toEqual([]);
  });

  const withFields = (changes: object) =>
    JSON.stringify({ offers: [{ ...remote, ...changes }] });

  it.each<[string, string | number | Error, RegExp]>([
    ['has an error status', 404, /HTTP 404/],
    ['cannot be reached', new Error('no network'), /no network/],
    ['is not JSON', '<html>ana@example.com', /not valid JSON/],
    ['has no offers field', '{}', /unexpected shape.*offers/s],
    ['has no published offer', withFields({ status: 'live' }), /published/],
    ['has no mode', withFields({ remote: null }), /remote/],
    ['has no country', withFields({ country_code: null }), /country_code/],
    ['has an odd date', withFields({ published_at: 'ayer' }), /published_at/],
  ])('fails when the list %s', async (_case, answer, reason) => {
    site.answer(LIST, answer);
    const error = await source
      .fetchOpenings()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/recruitee:joinready: the list /);
    expect(String(error)).toMatch(reason);
    expect(String(error)).not.toContain('@');
  });
});
