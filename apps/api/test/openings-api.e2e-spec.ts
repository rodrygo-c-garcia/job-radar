import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ListOpeningsUseCase } from '../src/openings/application/use-cases/list-openings.use-case.js';
import {
  type PublishedOpening,
  RegisterOpeningsUseCase,
} from '../src/openings/application/use-cases/register-openings.use-case.js';
import { normalizeText } from '../src/openings/domain/normalize-text.js';
import { startTestApp } from './support/start-test-app.js';

const FIRST = new Date('2026-03-10T07:00:00-04:00');
const SECOND = new Date('2026-03-10T11:00:00-04:00');

function publish(
  externalId: string,
  changes: Partial<PublishedOpening> = {},
): PublishedOpening {
  return {
    externalId,
    title: 'DESARROLLADOR DE SOFTWARE',
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    country: 'BO',
    remote: false,
    description: 'Texto inventado.\nCon dos líneas.',
    postedAt: new Date('2026-03-01T12:34:56.789Z'),
    closesAt: null,
    url: `https://example.com/${externalId}`,
    ...changes,
  };
}

const TITLES = {
  development: 'DESARROLLADOR DE SOFTWARE',
  qa: 'TESTER QA',
  data: 'ANALISTA DE DESARROLLO DATOS E INTELIGENCIA ARTIFICIAL',
  other: 'CAJERO',
};

describe('openings API', () => {
  let app: INestApplication<Server>;
  let database: DataSource;

  beforeAll(async () => {
    app = await startTestApp();
    database = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM job_opening');
  });

  /** Stores the complete list of a source, as a collection does. */
  function register(
    openings: PublishedOpening[],
    now = FIRST,
    sourceId = 'source:a',
  ) {
    return app
      .get(RegisterOpeningsUseCase, { strict: false })
      .execute({ sourceId, openings, now });
  }

  async function idOf(externalId: string): Promise<number> {
    const rows: { id: number }[] = await database.query(
      'SELECT id FROM job_opening WHERE external_id = $1',
      [externalId],
    );
    if (!rows[0]) throw new Error(`"${externalId}" is not stored`);
    return rows[0].id;
  }

  function get(path: string) {
    return request(app.getHttpServer()).get(path);
  }

  /** What the list answers, with only the external id of each opening. */
  async function list(query = '') {
    const { status, body } = await get(`/openings${query}`);
    expect(status, JSON.stringify(body)).toBe(200);
    const { items, ...page } = body as {
      items: { externalId: string }[];
      total: number;
      limit: number;
      offset: number;
    };
    return { ids: items.map(({ externalId }) => externalId), ...page };
  }

  async function idsOf(query: string) {
    return (await list(query)).ids;
  }

  describe('GET /openings', () => {
    it('answers an empty page when there is nothing stored', async () => {
      const { status, body } = await get('/openings');
      expect(status).toBe(200);
      expect(body).toEqual({ items: [], total: 0, limit: 50, offset: 0 });
    });

    it('answers every field of an opening except the description', async () => {
      await register([
        publish('1', { closesAt: new Date('2026-04-01T23:59:59-04:00') }),
      ]);
      const { body } = await get('/openings');
      expect(body).toEqual({
        items: [
          {
            id: await idOf('1'),
            sourceId: 'source:a',
            externalId: '1',
            title: 'DESARROLLADOR DE SOFTWARE',
            company: 'Empresa Inventada',
            location: 'COCHABAMBA',
            country: 'BO',
            countries: ['BO'],
            region: null,
            acceptsBolivia: 'unknown',
            remote: false,
            url: 'https://example.com/1',
            postedAt: '2026-03-01T12:34:56.789Z',
            closesAt: '2026-04-02T03:59:59.000Z',
            topic: 'development',
            acceptedPlace: true,
            acceptedCities: ['Cochabamba'],
            status: 'open',
            firstSeenAt: '2026-03-10T11:00:00.000Z',
            closedAt: null,
            mark: { status: 'new', reason: null, changedAt: null },
            sameJob: [],
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      });
    });

    it('says the countries and the region, in the list and in the detail', async () => {
      const ofChile = { country: 'CL', location: '', remote: true };
      await register([
        publish('several', { ...ofChile, acceptedFrom: ['PE', 'CL'] }),
        publish('wide', { ...ofChile, acceptedFrom: ['latam'] }),
        publish('one', { ...ofChile, acceptedFrom: ['PE'] }),
      ]);
      const expected = {
        several: ['CL', ['CL', 'PE'], 'latam', false, 'no'],
        wide: ['CL', ['CL'], 'latam', true, 'yes'],
        one: ['PE', ['PE'], null, false, 'no'],
      };
      for (const [id, values] of Object.entries(expected)) {
        const [country, countries, region, acceptedPlace, acceptsBolivia] =
          values;
        const job = {
          country,
          countries,
          region,
          acceptedPlace,
          acceptsBolivia,
        };
        const { body } = await get(`/openings/${await idOf(id)}`);
        expect(body).toMatchObject(job);
        const { items } = (await get('/openings')).body as {
          items: { externalId: string }[];
        };
        expect(items.find(({ externalId }) => externalId === id)).toMatchObject(
          job,
        );
      }
    });

    it('does not read the descriptions, only the ones of a detail', async () => {
      await register([publish('1')]);
      const { items } = await app
        .get(ListOpeningsUseCase, { strict: false })
        .execute({ status: 'open' }, { limit: 10, offset: 0 });
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ externalId: '1' });
      expect(items[0]).not.toHaveProperty('description');
    });

    it('goes from the newest posting to the oldest, then by id', async () => {
      const sameDate = new Date('2026-03-05T12:00:00Z');
      await register([
        publish('oldest', { postedAt: new Date('2026-03-01T12:00:00Z') }),
        publish('same 1', { postedAt: sameDate }),
        publish('newest', { postedAt: new Date('2026-03-09T12:00:00Z') }),
        publish('same 2', { postedAt: sameDate }),
        publish('same 3', { postedAt: sameDate }),
      ]);
      // An update must not change the order of equal dates.
      await database.query(
        `UPDATE job_opening SET title = title WHERE external_id = 'same 2'`,
      );
      expect(await idsOf('')).toEqual([
        'newest',
        'same 3',
        'same 2',
        'same 1',
        'oldest',
      ]);
    });

    it('uses the day it was found when its date is not known', async () => {
      // Found on 10 March.
      await register([
        publish('later', { postedAt: new Date('2026-03-11T12:00:00Z') }),
        publish('undated', { postedAt: null }),
        publish('earlier', { postedAt: new Date('2026-03-09T12:00:00Z') }),
      ]);
      expect(await idsOf('')).toEqual(['later', 'undated', 'earlier']);
      expect(await idsOf('?to=2026-03-09')).toEqual(['earlier']);

      const undated = {
        postedAt: null,
        firstSeenAt: '2026-03-10T11:00:00.000Z',
      };
      const { body } = await get('/openings?from=2026-03-10&to=2026-03-10');
      expect(body).toMatchObject({ items: [undated], total: 1 });
      const detail = await get(`/openings/${await idOf('undated')}`);
      expect(detail.body).toMatchObject(undated);
    });

    describe('pages', () => {
      // Equal dates, so only the id keeps the pages apart.
      const store = (count: number) =>
        register(Array.from({ length: count }, (_, i) => publish(`${i + 1}`)));

      it('never repeat or lose an opening', async () => {
        await store(5);
        expect(await list('?limit=2')).toEqual({
          ids: ['5', '4'],
          total: 5,
          limit: 2,
          offset: 0,
        });
        expect(await list('?limit=2&offset=2')).toEqual({
          ids: ['3', '2'],
          total: 5,
          limit: 2,
          offset: 2,
        });
        expect(await idsOf('?limit=2&offset=4')).toEqual(['1']);
      });

      it('are empty past the end, with the same total', async () => {
        await store(1);
        expect(await list('?offset=1')).toMatchObject({ ids: [], total: 1 });
      });

      it('have 50 openings by default and 100 at most', async () => {
        await store(101);
        expect(await idsOf('')).toHaveLength(50);
        const biggest = await list('?limit=100');
        expect(biggest.ids).toHaveLength(100);
        expect(biggest.total).toBe(101);
      });
    });

    describe('topic', () => {
      beforeEach(async () => {
        await register(
          Object.entries(TITLES).map(([topic, title]) =>
            publish(topic, { title }),
          ),
        );
      });

      it.each(Object.keys(TITLES))('finds the ones of %s', async (topic) => {
        expect(await list(`?topic=${topic}`)).toMatchObject({
          ids: [topic],
          total: 1,
        });
      });

      it.each(['?topic=qa,data', '?topic=qa&topic=data'])(
        'accepts several, as %s',
        async (query) => {
          expect((await idsOf(query)).sort()).toEqual(['data', 'qa']);
        },
      );
    });

    describe('city', () => {
      it.each([
        ['santa cruz', ['SANTA CRUZ DE LA SIERRA', 'Santa Cruz - Bolivia']],
        ['SÁNTA CRÚZ', ['SANTA CRUZ DE LA SIERRA', 'Santa Cruz - Bolivia']],
        ['potosi', ['Potosí']],
        ['POTOSÍ', ['Potosí']],
        // The accent as a separate character.
        ['potosi\u0301', ['Potosí']],
        ['nuflo', ['ÑUFLO DE CHÁVEZ']],
        ['ñuflo de chavez', ['ÑUFLO DE CHÁVEZ']],
        ['cruz de', ['SANTA CRUZ DE LA SIERRA']],
        [' sierra ', ['SANTA CRUZ DE LA SIERRA']],
        ['%', ['100% remoto']],
        ['0%', ['100% remoto']],
        ['_', ['EL_ALTO']],
        ['s_nta', []],
        ['s%a', []],
        ['\\', []],
        ["'", []],
        ['oruro', []],
      ])('"%s" finds %j', async (city, expected) => {
        const places = [
          'SANTA CRUZ DE LA SIERRA',
          'Santa Cruz - Bolivia',
          'Potosí',
          'ÑUFLO DE CHÁVEZ',
          '100% remoto',
          'EL_ALTO',
        ];
        await register(
          places.map((location) => publish(location, { location })),
        );
        const found = await list(`?city=${encodeURIComponent(city)}`);
        expect(found.ids.sort()).toEqual([...expected].sort());
        expect(found.total).toBe(expected.length);
      });

      it('treats case and accents like the rule of accepted places', async () => {
        const place = 'ÁÉÍÓÚÜÑÇÀÊÕØ áéíóúüñçàêõø';
        await register([publish('1', { location: place })]);
        const city = encodeURIComponent(normalizeText(place));
        expect(await idsOf(`?city=${city}`)).toEqual(['1']);
      });
    });

    it('status is open by default, or closed, or all', async () => {
      await register([publish('open'), publish('closed')]);
      await register([publish('open')], SECOND);

      expect(await list('')).toMatchObject({ ids: ['open'], total: 1 });
      expect(await idsOf('?status=open')).toEqual(['open']);
      expect(await idsOf('?status=closed')).toEqual(['closed']);
      expect(await idsOf('?status=all')).toEqual(['closed', 'open']);

      const { body } = await get('/openings?status=closed');
      expect(body).toMatchObject({
        items: [{ status: 'closed', closedAt: '2026-03-10T15:00:00.000Z' }],
      });
    });

    describe('from and to', () => {
      beforeEach(async () => {
        // The limits of 5 March in La Paz, which is 4 hours behind UTC.
        await register([
          publish('4th, last', {
            postedAt: new Date('2026-03-05T03:59:59.999Z'),
          }),
          publish('5th, first', { postedAt: new Date('2026-03-05T04:00:00Z') }),
          publish('5th, last', {
            postedAt: new Date('2026-03-06T03:59:59.999Z'),
          }),
          publish('6th, first', { postedAt: new Date('2026-03-06T04:00:00Z') }),
        ]);
      });

      it.each([
        ['?from=2026-03-05', ['6th, first', '5th, last', '5th, first']],
        ['?to=2026-03-05', ['5th, last', '5th, first', '4th, last']],
        ['?from=2026-03-05&to=2026-03-05', ['5th, last', '5th, first']],
        ['?from=2026-03-07', []],
        ['?to=2026-03-03', []],
        ['?from=0001-01-01&to=9999-12-31&limit=1', ['6th, first']],
      ])('%s includes both days of La Paz', async (query, expected) => {
        expect(await idsOf(query)).toEqual(expected);
      });
    });

    it('combines the filters', async () => {
      const santaCruz = { location: 'SANTA CRUZ DE LA SIERRA' };
      await register([
        publish('both', santaCruz),
        publish('only topic'),
        publish('only city', { ...santaCruz, title: TITLES.other }),
        publish('old', {
          ...santaCruz,
          postedAt: new Date('2026-01-01T12:00:00Z'),
        }),
      ]);
      expect(await list('?topic=development&city=santa%20cruz')).toMatchObject({
        ids: ['both', 'old'],
        total: 2,
      });
      expect(
        await idsOf('?topic=development&city=santa%20cruz&from=2026-02-01'),
      ).toEqual(['both']);
    });

    it.each([
      ['?topic=sales', 'topic'],
      ['?topic=qa,sales', 'topic'],
      ['?topic=', 'topic'],
      ['?city=', 'city'],
      ['?city=%20', 'city'],
      ['?city=%00', 'city'],
      ['?city=a&city=b', 'city'],
      // Only accents: without them nothing is left to search.
      ['?city=%CC%81', 'city'],
      ['?city=%CC%81%20%CC%83', 'city'],
      ['?status=pending', 'status'],
      ['?status=', 'status'],
      ['?from=05/03/2026', 'from'],
      ['?from=2026-02-30', 'from'],
      ['?from=0000-01-01', 'from'],
      ['?to=2026-03-05T10:00:00Z', 'to'],
      ['?to=tomorrow', 'to'],
      ['?from=2026-03-06&to=2026-03-05', 'from'],
      ['?limit=0', 'limit'],
      ['?limit=101', 'limit'],
      ['?limit=ten', 'limit'],
      ['?limit=1.5', 'limit'],
      ['?limit=', 'limit'],
      ['?limit=1&limit=2', 'limit'],
      ['?offset=-1', 'offset'],
      ['?offset=', 'offset'],
      ['?offset=99999999999999999999', 'offset'],
      ['?page=2', 'page'],
      ['?City=oruro', 'City'],
      // Only for the other modules, through ListOpeningsUseCase.
      ['?acceptedPlace=true', 'acceptedPlace'],
      // The panel filters by itself.
      ['?country=CL', 'country'],
    ])('answers 400 to %s and names %s', async (query, name) => {
      const { status, body } = await get(`/openings${query}`);
      expect(status).toBe(400);
      expect(body).toEqual({
        statusCode: 400,
        error: 'Bad Request',
        message: [expect.stringMatching(new RegExp(`\\b${name}\\b`))],
      });
    });

    it('names every wrong parameter at once', async () => {
      const { body } = await get('/openings?limit=0&status=x&page=2');
      expect(body).toMatchObject({
        message: expect.arrayContaining([
          expect.stringMatching(/^limit: /),
          expect.stringMatching(/^status: /),
          expect.stringMatching(/"page"/),
        ]),
      });
    });
  });

  describe('ListOpeningsUseCase, as the other modules use it', () => {
    async function listed(
      ...input: Parameters<ListOpeningsUseCase['execute']>
    ) {
      const { items, total } = await app
        .get(ListOpeningsUseCase, { strict: false })
        .execute(...input);
      return { ids: items.map(({ externalId }) => externalId), total };
    }

    it('filters by accepted place, together with the other filters', async () => {
      await register([
        publish('accepted'),
        publish('far', { location: 'LA PAZ' }),
        publish('remote', { location: 'LA PAZ', remote: true }),
        publish('cashier', { title: TITLES.other }),
      ]);
      const page = { limit: 10, offset: 0 };
      const topics = ['development' as const];
      expect(
        await listed({ status: 'open', topics, acceptedPlace: true }, page),
      ).toEqual({ ids: ['remote', 'accepted'], total: 2 });
      expect(
        await listed({ status: 'open', topics, acceptedPlace: false }, page),
      ).toEqual({ ids: ['far'], total: 1 });
      expect((await listed({ status: 'open' }, page)).total).toBe(4);
    });

    it('gives every opening when no page is asked', async () => {
      await register(
        Array.from({ length: 120 }, (_, i) => publish(`${i + 1}`)),
      );
      const { ids, total } = await listed({ status: 'open' });
      expect(ids).toHaveLength(120);
      expect(total).toBe(120);
    });
  });

  describe('GET /openings/:id', () => {
    it('answers one opening with its description', async () => {
      await register([publish('1'), publish('2')]);
      const { body: page } = await get('/openings');
      const { items } = page as { items: { id: number }[] };

      const { status, body } = await get(`/openings/${items[0]?.id}`);
      expect(status).toBe(200);
      expect(body).toEqual({
        ...items[0],
        description: 'Texto inventado.\nCon dos líneas.',
      });
    });

    it('answers a closed opening too', async () => {
      await register([publish('1')]);
      await register([], SECOND);
      const { body } = await get(`/openings/${await idOf('1')}`);
      expect(body).toMatchObject({ externalId: '1', status: 'closed' });
    });

    // The last one does not fit in the id column.
    it.each(['0', '2147483647', '2147483648'])(
      'answers 404 when no opening has the id %s',
      async (id) => {
        const { status, body } = await get(`/openings/${id}`);
        expect(status).toBe(404);
        expect(body).toEqual({
          statusCode: 404,
          error: 'Not Found',
          message: `No opening has the id ${id}`,
        });
      },
    );

    it.each(['abc', '1abc', '1.5', '-1', '1e3', '%20', '99999999999999999999'])(
      'answers 400 when the id is "%s"',
      async (id) => {
        const { status, body } = await get(`/openings/${id}`);
        expect(status).toBe(400);
        expect(body).toEqual({
          statusCode: 400,
          error: 'Bad Request',
          message: [expect.stringMatching(/^id: /)],
        });
      },
    );
  });

  describe('sameJob', () => {
    const linkTo = async (externalId: string, sourceId: string) => ({
      openingId: await idOf(externalId),
      sourceId,
      url: `https://example.com/${externalId}`,
      postedAt: '2026-03-01T12:34:56.789Z',
    });

    /** The external ids of the twins of each opening of a list. */
    async function twinsOf(query = '') {
      const { body } = await get(`/openings${query}`);
      const { items, total } = body as {
        items: { externalId: string; sameJob: { url: string }[] }[];
        total: number;
      };
      const twins = items.map(({ externalId, sameJob }) => [
        externalId,
        sameJob.map(({ url }) => url.split('/').at(-1)),
      ]);
      return { twins: Object.fromEntries(twins) as unknown, total };
    }

    it('links the postings of one job, and the list has all of them', async () => {
      await register([publish('a'), publish('alone', { title: TITLES.qa })]);
      await register([publish('b')], FIRST, 'source:b');
      const { body } = await get('/openings');
      expect(body).toMatchObject({
        items: [
          { externalId: 'b', sameJob: [await linkTo('a', 'source:a')] },
          { externalId: 'alone', sameJob: [] },
          { externalId: 'a', sameJob: [await linkTo('b', 'source:b')] },
        ],
        total: 3,
      });
      for (const [id, twin, source] of [
        ['a', 'b', 'source:b'],
        ['b', 'a', 'source:a'],
      ] as const) {
        const detail = await get(`/openings/${await idOf(id)}`);
        expect(detail.body).toMatchObject({
          externalId: id,
          sameJob: [await linkTo(twin, source)],
        });
      }
    });

    it('has the date of each posting, or null when it is not known', async () => {
      await register([publish('a')]);
      await register([publish('b', { postedAt: null })], FIRST, 'source:b');
      const a = await get(`/openings/${await idOf('a')}`);
      expect(a.body).toMatchObject({
        postedAt: '2026-03-01T12:34:56.789Z',
        sameJob: [{ ...(await linkTo('b', 'source:b')), postedAt: null }],
      });
      const b = await get(`/openings/${await idOf('b')}`);
      expect(b.body).toMatchObject({
        postedAt: null,
        sameJob: [await linkTo('a', 'source:a')],
      });
    });

    it('does not depend on the page nor on the other filters', async () => {
      await register([publish('a')]);
      await register(
        [publish('b', { postedAt: new Date('2026-03-05T12:00:00Z') })],
        FIRST,
        'source:b',
      );
      expect(await twinsOf('?limit=1')).toEqual({
        twins: { b: ['a'] },
        total: 2,
      });
      expect(await twinsOf('?to=2026-03-02')).toEqual({
        twins: { a: ['b'] },
        total: 1,
      });
    });

    it('links open postings only with open ones, and closed with closed', async () => {
      await register([publish('a')]);
      await register([publish('b')], FIRST, 'source:b');
      await register([publish('c')], FIRST, 'source:c');
      await register([], SECOND, 'source:c');
      expect(await twinsOf('?status=all')).toEqual({
        twins: { a: ['b'], b: ['a'], c: [] },
        total: 3,
      });

      await register([], SECOND, 'source:b');
      expect(await twinsOf()).toEqual({ twins: { a: [] }, total: 1 });
      expect(await twinsOf('?status=closed')).toEqual({
        twins: { b: ['c'], c: ['b'] },
        total: 2,
      });
      expect((await get(`/openings/${await idOf('b')}`)).body).toMatchObject({
        sameJob: [await linkTo('c', 'source:c')],
      });
    });
  });

  it('has no way to change an opening', async () => {
    await register([publish('1')]);
    const path = `/openings/${await idOf('1')}`;
    const server = request(app.getHttpServer());
    expect((await server.post('/openings').send({})).status).toBe(404);
    expect((await server.patch(path).send({})).status).toBe(404);
    expect((await server.delete(path)).status).toBe(404);
  });
});
