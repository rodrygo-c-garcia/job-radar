import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  ANALYSIS_REPOSITORY,
  type AnalysisRepository,
} from '../src/analysis/application/ports/analysis-repository.port.js';
import type { JobReading } from '../src/analysis/domain/job-reading.js';
import {
  MARK_REPOSITORY,
  type MarkRepository,
} from '../src/openings/application/ports/mark-repository.port.js';
import {
  type PublishedOpening,
  RegisterOpeningsUseCase,
} from '../src/openings/application/use-cases/register-openings.use-case.js';
import { startTestApp } from './support/start-test-app.js';

const NEW = { status: 'new', reason: null, changedAt: null };
const A_TIME = expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/) as string;

const reading: JobReading = {
  requirements: [
    {
      text: 'Java',
      kind: 'technology',
      importance: 'required',
      isMain: true,
      status: 'met',
      evidence: 'Java en Empresa Inventada',
    },
  ],
  role: 'backend',
  level: 'unknown',
  yearsRequired: null,
  isPaid: null,
  workplace: {
    mode: 'unknown',
    fromBolivia: 'unknown',
    evidence: '',
  },
  reason: 'Pide lo que ya usa.',
  warnings: [],
  cvHighlights: [],
  bestCase: null,
};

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
    description: 'Texto inventado.',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${externalId}`,
    ...changes,
  };
}

describe('marks of the openings', () => {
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
    for (const table of ['opening_mark', 'job_analysis', 'job_opening']) {
      await database.query(`DELETE FROM ${table}`);
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Stores the complete list of a source, as a collection does. */
  function read(source: string, ...openings: PublishedOpening[]) {
    return app
      .get(RegisterOpeningsUseCase, { strict: false })
      .execute({ sourceId: `source:${source}`, openings, now: new Date() });
  }

  async function idOf(externalId: string): Promise<number> {
    const rows: { id: number }[] = await database.query(
      'SELECT id FROM job_opening WHERE external_id = $1',
      [externalId],
    );
    if (!rows[0]) throw new Error(`"${externalId}" is not stored`);
    return rows[0].id;
  }

  async function analyze(externalId: string, score = 100) {
    await app
      .get<AnalysisRepository>(ANALYSIS_REPOSITORY, { strict: false })
      .save({
        openingId: await idOf(externalId),
        profileVersion: 'p',
        contentVersion: 'c',
        model: 'some-model',
        yearsOfExperience: 3,
        reading:
          score === 100 ? reading : { ...reading, role: 'other' as const },
        score,
        level: 'apply',
        rulesVersion: 1,
        analyzedAt: new Date(),
      });
  }

  const get = (path: string) => request(app.getHttpServer()).get(path);

  const put = (id: number | string, body: string | object) =>
    request(app.getHttpServer())
      .put(`/openings/${id}/mark`)
      .set('X-Job-Radar', 'panel')
      .type('json')
      .send(body);

  async function mark(externalId: string, status: string, reason?: string) {
    const answer = await put(await idOf(externalId), { status, reason });
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    return answer.body as object;
  }

  async function markOf(externalId: string) {
    const { body } = await get(`/openings/${await idOf(externalId)}`);
    return (body as { mark: unknown }).mark;
  }

  /** "external id: status" of each opening of the list, and the total. */
  async function openings(query = '') {
    const { status, body } = await get(`/openings${query}`);
    expect(status, JSON.stringify(body)).toBe(200);
    const { items, total } = body as {
      items: { externalId: string; mark: { status: string } }[];
      total: number;
    };
    return {
      items: items.map((one) => `${one.externalId}: ${one.mark.status}`),
      total,
    };
  }

  async function analyses(query = '') {
    const { status, body } = await get(`/analyses${query}`);
    expect(status, JSON.stringify(body)).toBe(200);
    const { items, total } = body as {
      items: { opening: { url: string }; mark: { status: string } }[];
      total: number;
    };
    return {
      items: items.map(
        (one) => `${one.opening.url.split('/').at(-1)}: ${one.mark.status}`,
      ),
      total,
    };
  }

  /** The mark in the lists and details of the openings and the analyses. */
  async function everywhere(externalId: string) {
    const id = await idOf(externalId);
    const [list, detail, analysisList, analysis] = await Promise.all(
      ['/openings', `/openings/${id}`, '/analyses', `/analyses/${id}`].map(
        async (path) => (await get(path)).body as object,
      ),
    );
    return [
      (list as { items: { mark: unknown }[] }).items[0]?.mark,
      (detail as { mark: unknown }).mark,
      (analysisList as { items: { mark: unknown }[] }).items[0]?.mark,
      (analysis as { mark: unknown }).mark,
    ];
  }

  describe('PUT /openings/:id/mark', () => {
    beforeEach(async () => {
      await read('a', publish('a'));
      await analyze('a');
    });

    it('is new until it is marked, in the lists and the details', async () => {
      expect(await everywhere('a')).toEqual([NEW, NEW, NEW, NEW]);
    });

    it.each(['seen', 'interested', 'discarded', 'applied'])(
      'saves %s, and the lists and the details have it',
      async (status) => {
        const before = Date.now();
        const saved = await mark('a', status);
        expect(saved).toEqual({ status, reason: null, changedAt: A_TIME });
        const { changedAt } = saved as { changedAt: string };
        expect(Date.parse(changedAt)).toBeGreaterThanOrEqual(before);
        expect(Date.parse(changedAt)).toBeLessThanOrEqual(Date.now());
        expect(await everywhere('a')).toEqual([saved, saved, saved, saved]);
      },
    );

    it('undoes with the previous one, also back to new', async () => {
      await mark('a', 'discarded', 'Queda lejos');
      await mark('a', 'applied');
      expect(await mark('a', 'discarded', 'Queda lejos')).toEqual({
        status: 'discarded',
        reason: 'Queda lejos',
        changedAt: A_TIME,
      });
      // As the panel reads it: a mark without a reason has null.
      const undone = await put(await idOf('a'), {
        status: 'new',
        reason: null,
      });
      expect(undone.status).toBe(200);
      expect(undone.body).toEqual(NEW);
      expect(await everywhere('a')).toEqual([NEW, NEW, NEW, NEW]);
    });

    it.each([
      ['trims it', '  Pide inglés \n', 'Pide inglés'],
      ['an empty one is null', '', null],
      ['one with only spaces is null', ' \n ', null],
      ['null is null', null, null],
      ['the longest', ` ${'a'.repeat(500)} `, 'a'.repeat(500)],
    ])('reason of discarded: %s', async (_, reason, expected) => {
      const { status, body } = await put(await idOf('a'), {
        status: 'discarded',
        reason,
      });
      expect(status).toBe(200);
      expect(body).toMatchObject({ status: 'discarded', reason: expected });
      expect(await markOf('a')).toEqual(body);
    });

    it.each<[string, string | object, RegExp]>([
      ['an unknown status', { status: 'liked' }, /^status: /],
      ['another case', { status: 'Seen' }, /^status: /],
      ['no status', {}, /^status: /],
      ['a null status', { status: null }, /^status: /],
      ['an unknown field', { status: 'seen', note: 'x' }, /"note"/],
      ['the date', { status: 'seen', changedAt: '2026-01-01' }, /"changedAt"/],
      ['a reason with seen', { status: 'seen', reason: 'x' }, /^reason: /],
      ['a reason with new', { status: 'new', reason: 'x' }, /^reason: /],
      ['a number', { status: 'discarded', reason: 1 }, /^reason: /],
      [
        'a reason too long',
        { status: 'discarded', reason: 'a'.repeat(501) },
        /^reason: /,
      ],
      [
        'a zero character',
        { status: 'discarded', reason: 'a\0b' },
        /^reason: /,
      ],
      ['a list', [], /object/],
      ['nothing', '', /^status: /],
    ])('answers 400 to %s and changes nothing', async (_, sent, message) => {
      const before = await mark('a', 'discarded', 'Queda lejos');
      const { status, body } = await put(await idOf('a'), sent);
      expect(status).toBe(400);
      expect(body).toEqual({
        statusCode: 400,
        error: 'Bad Request',
        message: [expect.stringMatching(message)],
      });
      expect(await markOf('a')).toEqual(before);
    });

    it('answers 400 to a broken JSON and changes nothing', async () => {
      const { status, body } = await put(await idOf('a'), '{"status": ');
      expect(status).toBe(400);
      expect(body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
      expect(await markOf('a')).toEqual(NEW);
    });

    it.each(['0', '2147483648'])(
      'answers 404 when no opening has the id %s, and saves nothing',
      async (id) => {
        const { status, body } = await put(id, { status: 'seen' });
        expect(status).toBe(404);
        expect(body).toEqual({
          statusCode: 404,
          error: 'Not Found',
          message: `No opening has the id ${id}`,
        });
        expect(await database.query('SELECT * FROM opening_mark')).toEqual([]);
      },
    );

    it('answers 400 to a wrong id', async () => {
      const { status, body } = await put('abc', { status: 'seen' });
      expect(status).toBe(400);
      expect(body).toMatchObject({
        message: [expect.stringMatching(/^id: /)],
      });
    });

    it('does not change the score nor the posting', async () => {
      const id = await idOf('a');
      const stored = () =>
        Promise.all(
          ['job_opening', 'job_analysis'].map((table): Promise<unknown> =>
            database.query(`SELECT * FROM ${table}`),
          ),
        );
      const [before, analysis] = [
        await stored(),
        (await get(`/analyses/${id}`)).body as object,
      ];
      const discarded = await mark('a', 'discarded');
      expect(await stored()).toEqual(before);
      expect((await get(`/analyses/${id}`)).body).toEqual({
        ...analysis,
        mark: discarded,
      });
    });
  });

  it('keeps the mark when the site is read, edits, closes or reopens it', async () => {
    await read('a', publish('a'));
    const saved = await mark('a', 'discarded', 'Queda lejos');
    await read('a', publish('a'));
    expect(await markOf('a')).toEqual(saved);
    await read('a', publish('a', { title: 'TESTER QA', location: 'LA PAZ' }));
    expect(await markOf('a')).toEqual(saved);
    await read('a');
    expect(await markOf('a')).toEqual(saved);
    expect(await openings('?status=closed')).toEqual({
      items: ['a: discarded'],
      total: 1,
    });
    await read('a', publish('a'));
    expect(await markOf('a')).toEqual(saved);
  });

  describe('of a job in several sources', () => {
    it.each(['a', 'b'])('holds for the twins, marked in "%s"', async (one) => {
      await read('a', publish('a'), publish('alone', { title: 'TESTER QA' }));
      await read('b', publish('b'));
      const saved = await mark(one, 'interested');
      expect(await markOf('a')).toEqual(saved);
      expect(await markOf('b')).toEqual(saved);
      expect(await markOf('alone')).toEqual(NEW);
      expect(await openings('?mark=interested')).toEqual({
        items: ['b: interested', 'a: interested'],
        total: 2,
      });

      await mark(one === 'a' ? 'b' : 'a', 'new');
      expect(await markOf('a')).toEqual(NEW);
      expect(await markOf('b')).toEqual(NEW);
    });

    it('reaches a twin that arrives later, which keeps it alone', async () => {
      await read('a', publish('a'));
      const saved = await mark('a', 'applied');
      await read('b', publish('b'));
      expect(await markOf('b')).toEqual(saved);
      await analyze('b');
      expect(await analyses('?mark=applied')).toEqual({
        items: ['b: applied'],
        total: 1,
      });

      await read('a');
      expect(await markOf('b')).toEqual(saved);
      expect(await markOf('a')).toEqual(saved);
    });

    it('stays when the posting that was marked changes its title', async () => {
      await read('a', publish('a'));
      const saved = await mark('a', 'applied');
      await read('b', publish('b'));
      await read('a', publish('a', { title: 'TESTER QA' }));
      expect(await markOf('a')).toEqual(saved);
      expect(await markOf('b')).toEqual(saved);
    });

    it('is the most recent one when two marked jobs become one', async () => {
      await read('a', publish('a', { title: 'TESTER QA' }));
      await read('b', publish('b'));
      await mark('a', 'applied');
      const latest = await mark('b', 'discarded', 'Queda lejos');
      await read('a', publish('a'));
      expect(await markOf('a')).toEqual(latest);
      expect(await markOf('b')).toEqual(latest);
      expect(await openings('?mark=applied')).toEqual({ items: [], total: 0 });

      // Still, when the one with the latest change closes.
      await read('b');
      expect(await markOf('a')).toEqual(latest);

      await read('b', publish('b'));
      await mark('a', 'new');
      expect(await markOf('a')).toEqual(NEW);
      expect(await markOf('b')).toEqual(NEW);
    });

    it('is of each one while only one is open, and then the latest', async () => {
      await read('a', publish('a'));
      await read('b', publish('b'));
      const both = await mark('a', 'interested');
      await read('a');
      expect(await markOf('a')).toEqual(both);
      expect(await markOf('b')).toEqual(both);

      const open = await mark('b', 'applied');
      expect(await markOf('a')).toEqual(both);
      expect(await openings('?status=all')).toEqual({
        items: ['b: applied', 'a: interested'],
        total: 2,
      });

      await read('a', publish('a'));
      expect(await markOf('a')).toEqual(open);
      expect(await markOf('b')).toEqual(open);
    });

    it('does not bring back an undone mark when a twin reopens', async () => {
      await read('a', publish('a'));
      await read('b', publish('b'));
      await mark('a', 'interested');
      await read('a');
      await mark('b', 'new');
      await read('a', publish('a'));
      expect(await markOf('a')).toEqual(NEW);
      expect(await markOf('b')).toEqual(NEW);
    });

    it.each(['new', 'applied'])(
      'keeps %s when both close and the first one opens again',
      async (status) => {
        await read('a', publish('a'));
        await read('b', publish('b'));
        await mark('a', 'interested');
        await read('a');
        await mark('b', status);
        await read('b');
        const shown = await markOf('a');
        expect(shown).toMatchObject({ status });

        await read('a', publish('a'));
        expect(await markOf('a')).toEqual(shown);
      },
    );

    it('is not of a job published after the marked one closed', async () => {
      await read('a', publish('a'));
      const saved = await mark('a', 'discarded');
      await read('a');
      await read('b', publish('b'));
      expect(await markOf('a')).toEqual(saved);
      expect(await markOf('b')).toEqual(NEW);

      // Both closed are one job for the rule, so they have one state.
      await read('b');
      expect(await markOf('b')).toEqual(saved);
      // Reopened, it is again the other job, as before.
      await read('b', publish('b'));
      expect(await markOf('b')).toEqual(NEW);
      expect(await markOf('a')).toEqual(saved);
    });

    it('never replaces a mark with an older one of a twin', async () => {
      await read('a', publish('a'));
      const saved = await mark('a', 'applied');
      await app
        .get<MarkRepository>(MARK_REPOSITORY, { strict: false })
        .saveNewer([
          {
            openingId: await idOf('a'),
            status: 'seen',
            reason: null,
            changedAt: new Date('2026-01-01T12:00:00Z'),
          },
        ]);
      expect(await markOf('a')).toEqual(saved);
    });
  });

  describe('as a filter', () => {
    const STATUSES = ['seen', 'interested', 'discarded', 'applied'];

    /** One of each status, and one that was undone. The last id goes first. */
    beforeEach(async () => {
      const ids = ['new', ...STATUSES, 'undone'];
      await read(
        'a',
        ...ids.map((id) => publish(id, { title: `DESARROLLADOR ${id}` })),
      );
      for (const id of ids) await analyze(id);
      for (const id of STATUSES) await mark(id, id);
      await mark('undone', 'seen');
      await mark('undone', 'new');
    });

    it.each([
      ['?mark=new', ['undone: new', 'new: new']],
      ['?mark=seen', ['seen: seen']],
      ['?mark=interested', ['interested: interested']],
      ['?mark=discarded', ['discarded: discarded']],
      ['?mark=applied', ['applied: applied']],
      ['?mark=applied,seen', ['applied: applied', 'seen: seen']],
      ['?mark=applied&mark=seen', ['applied: applied', 'seen: seen']],
      ['?mark=new,seen&limit=2&offset=1', ['seen: seen', 'new: new']],
      ['?mark=seen&status=closed', []],
    ])('%s finds only those, in both lists', async (query, items) => {
      const total = query.includes('limit') ? 3 : items.length;
      expect(await openings(query)).toEqual({ items, total });
      expect(await analyses(query)).toEqual({ items, total });
    });

    it('works together with the other filters', async () => {
      await read('b', publish('qa', { title: 'TESTER QA' }));
      await analyze('qa', 75);
      await mark('qa', 'seen');
      expect(await openings('?mark=seen')).toMatchObject({ total: 2 });
      expect(await openings('?mark=seen&topic=qa')).toEqual({
        items: ['qa: seen'],
        total: 1,
      });
      expect(await openings('?mark=applied&topic=qa')).toEqual({
        items: [],
        total: 0,
      });
      expect(await analyses('?mark=seen&level=apply')).toMatchObject({
        total: 2,
      });
      expect(await analyses('?mark=seen&level=low')).toEqual({
        items: [],
        total: 0,
      });
    });

    it.each(['?mark=', '?mark=liked', '?mark=seen,liked', '?mark=Seen'])(
      'answers 400 to %s in both lists',
      async (query) => {
        for (const path of ['/openings', '/analyses']) {
          const { status, body } = await get(`${path}${query}`);
          expect(status).toBe(400);
          expect(body).toEqual({
            statusCode: 400,
            error: 'Bad Request',
            message: [expect.stringMatching(/^mark/)],
          });
        }
      },
    );
  });

  it('makes the same queries for a list of any length', async () => {
    const runner = Object.getPrototypeOf(database.createQueryRunner()) as {
      query: (...input: unknown[]) => unknown;
    };
    const store = async (count: number) => {
      const ids = Array.from({ length: count }, (_, index) => `${index}`);
      await read(
        'a',
        ...ids.map((id) => publish(id, { title: `DESARROLLADOR ${id}` })),
      );
      for (const id of ids) {
        await analyze(id);
        await mark(id, 'seen');
      }
    };
    const count = async (path: string) => {
      const query = vi.spyOn(runner, 'query');
      expect((await get(path)).status).toBe(200);
      const calls = query.mock.calls.length;
      query.mockRestore();
      return calls;
    };
    for (const path of ['/openings?mark=seen', '/analyses?mark=seen']) {
      await store(1);
      const one = await count(path);
      expect(one).toBeGreaterThan(0);
      await store(12);
      expect(await count(path)).toBe(one);
    }
  });
});
