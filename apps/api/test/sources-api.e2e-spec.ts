import type { Server } from 'node:http';
import { type INestApplication, Logger } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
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
  type CollectedOpening,
  type JobSource,
  SourceReadError,
} from '../src/collection/application/ports/job-source.port.js';
import { CollectSourcesUseCase } from '../src/collection/application/use-cases/collect-sources.use-case.js';
import { nextScheduledTime } from '../src/collection/domain/collection-schedule.js';
import type { SourceResponse } from '../src/collection/presentation/source-response.js';
import {
  COLLECTION_JOB,
  ScheduledCollection,
} from '../src/collection/presentation/scheduled-collection.js';
import { type Deferred, defer } from './support/deferred.js';
import { startTestApp } from './support/start-test-app.js';

// Turned on only for this file, before the imports above load the settings.
// startTestApp refuses to start like this without its own sources.
vi.hoisted(() => {
  process.env.COLLECTION_ENABLED = 'true';
});

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/** Answers what each test says, at once or when it wants. */
class FakeSource implements JobSource {
  reads = 0;
  answer: () => Promise<CollectedOpening[]> = () => Promise.resolve([]);

  constructor(
    readonly id: string,
    readonly country: string | null,
  ) {}

  get name(): string {
    return `${this.id.replace('source:', '')}.example.com`;
  }

  fetchOpenings(): Promise<CollectedOpening[]> {
    this.reads++;
    return this.answer();
  }

  /** The next reads wait for the test. */
  hold(): Deferred<CollectedOpening[]> {
    const answer = defer<CollectedOpening[]>();
    this.answer = () => answer.promise;
    return answer;
  }
}

function opening(externalId: string): CollectedOpening {
  return {
    sourceId: 'source:a',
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
  };
}

describe('sources API', () => {
  let app: INestApplication<Server>;
  let database: DataSource;
  let a: FakeSource;
  let b: FakeSource;

  beforeEach(async () => {
    a.reads = 0;
    b.reads = 0;
    a.answer = b.answer = () => Promise.resolve([]);
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockReturnValue();
    }
    await clean();
  });

  beforeAll(async () => {
    a = new FakeSource('source:a', 'BO');
    b = new FakeSource('source:b', null);
    app = await start();
    database = app.get(DataSource);
  });

  afterEach(async () => {
    await ended();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await clean();
    await app?.close();
  });

  /** Its reads happen only when a test asks for them. */
  async function start() {
    const started = await startTestApp({ sources: [a, b] });
    await started.get(SchedulerRegistry).getCronJob(COLLECTION_JOB).stop();
    await ended(started);
    return started;
  }

  async function clean() {
    await database.query('DELETE FROM source_run');
    await database.query('DELETE FROM source_setting');
    await database.query('DELETE FROM job_opening');
  }

  const ended = (one = app) =>
    vi.waitFor(() =>
      expect(one.get(CollectSourcesUseCase, { strict: false }).isRunning).toBe(
        false,
      ),
    );
  const check = () =>
    app.get(ScheduledCollection, { strict: false }).collectDue();

  const server = (one = app) => request(one.getHttpServer());
  const read = (id: string) =>
    server().post(`/sources/${id}/runs`).set('X-Job-Radar', 'panel');
  const put = (id: string, body: object) =>
    server().put(`/sources/${id}`).set('X-Job-Radar', 'panel').send(body);

  async function list(one = app) {
    const { status, body } = await server(one).get('/sources');
    expect(status).toBe(200);
    return body as [SourceResponse, SourceResponse];
  }

  async function saveRun(
    status: string,
    startedAt: Date,
    { finishedAt = startedAt, id = 'source:a' } = {},
  ) {
    await database.query(
      `INSERT INTO source_run (source_id, started_at, finished_at, status,
                               found, added, updated, closed, reopened, error)
       VALUES ($1, $2, $3, $4, 5, 2, 3, 1, 0, 'https://secret.example.com')`,
      [id, startedAt, finishedAt, status],
    );
  }

  const ago = (ms: number) => new Date(Date.now() - ms);

  function runs(): Promise<unknown> {
    return database.query(
      `SELECT source_id AS id, status, is_manual AS "isManual"
       FROM source_run ORDER BY id`,
    );
  }

  describe('GET /sources', () => {
    it('has the known sources in order, with the last read and no error', async () => {
      await saveRun('ok', ago(3 * HOUR_MS), { id: 'source:b' });
      await saveRun('ok', ago(3 * HOUR_MS), { id: 'source:removed' });
      const since = ago(2 * HOUR_MS);
      await saveRun('empty', since, { id: 'source:b' });
      const last = ago(HOUR_MS);
      const finishedAt = ago(HOUR_MS - 1000);
      await saveRun('failed', last, { id: 'source:b', finishedAt });

      const before = Date.now();
      const sources = await list();
      expect(sources).toEqual([
        {
          id: 'source:a',
          name: 'a.example.com',
          country: 'BO',
          enabled: true,
          lastRun: null,
          failingSince: null,
          isRunning: false,
          nextRunAt: expect.any(String) as string,
        },
        {
          id: 'source:b',
          name: 'b.example.com',
          country: null,
          enabled: true,
          lastRun: {
            status: 'failed',
            startedAt: last.toISOString(),
            finishedAt: finishedAt.toISOString(),
            found: 5,
            added: 2,
            closed: 1,
          },
          failingSince: since.toISOString(),
          isRunning: false,
          nextRunAt: expect.any(String) as string,
        },
      ]);
      const next = Date.parse(sources[0].nextRunAt ?? '');
      expect(next).toBeGreaterThanOrEqual(before);
      expect(next).toBeLessThanOrEqual(Date.now());
    });

    it('gives the next scheduled time after a good read', async () => {
      const before = nextScheduledTime(new Date()).toISOString();
      await saveRun('ok', new Date());
      const [{ nextRunAt }] = await list();
      // The time can pass during the test.
      expect([before, nextScheduledTime(new Date()).toISOString()]).toContain(
        nextRunAt,
      );
    });

    it('reads the history of all the sources at once', async () => {
      for (const id of ['source:a', 'source:b']) {
        await saveRun('ok', ago(HOUR_MS), { id });
      }
      const runner = Object.getPrototypeOf(database.createQueryRunner()) as {
        query: (...input: unknown[]) => unknown;
      };
      const query = vi.spyOn(runner, 'query');
      try {
        await list();
        const about = query.mock.calls.filter(([sql]) =>
          /source_(run|setting)/.test(String(sql)),
        );
        expect(about).toHaveLength(2);
      } finally {
        query.mockRestore();
      }
    });
  });

  describe('PUT /sources/:id', () => {
    it('turns off a source, which keeps its openings and is not read', async () => {
      a.answer = () => Promise.resolve([opening('1')]);
      await check();
      const stored = (): Promise<unknown> =>
        database.query('SELECT *, xmin FROM job_opening');
      const before = await stored();
      const [source] = await list();

      const { status, body } = await put('source:a', { enabled: false });
      expect(status).toBe(200);
      expect(body).toEqual({ ...source, enabled: false, nextRunAt: null });
      expect((await list())[0]).toEqual(body);

      await database.query('DELETE FROM source_run');
      await check();
      expect(await runs()).toEqual([
        { id: 'source:b', status: 'ok', isManual: false },
      ]);
      expect(await stored()).toEqual(before);
    });

    it('stays off after a restart, until it is on again', async () => {
      await put('source:a', { enabled: false });
      const restarted = await start();
      try {
        expect(a.reads).toBe(0);
        expect(b.reads).toBe(1);
        expect((await list(restarted))[0].enabled).toBe(false);
      } finally {
        await restarted.close();
      }

      const { body } = await put('source:a', { enabled: true });
      expect(body).toMatchObject({ enabled: true });
      expect((body as SourceResponse).nextRunAt).not.toBeNull();
      await check();
      expect([a.reads, b.reads]).toEqual([1, 1]);
    });

    it('changes nothing when the value is the same', async () => {
      const settings = (): Promise<unknown> =>
        database.query('SELECT * FROM source_setting');
      const since = ago(HOUR_MS);
      await saveRun('empty', since);
      // It would forget the incident.
      const { body } = await put('source:a', { enabled: true });
      expect(body).toMatchObject({ failingSince: since.toISOString() });
      expect(await settings()).toEqual([]);

      await put('source:a', { enabled: false });
      const off = await settings();
      expect((await put('source:a', { enabled: false })).status).toBe(200);
      expect(await settings()).toEqual(off);

      await put('source:a', { enabled: true });
      const on = await settings();
      expect((await put('source:a', { enabled: true })).status).toBe(200);
      expect(await settings()).toEqual(on);
      expect(on).toHaveLength(1);
      expect(on).not.toEqual(off);
    });

    it('lets a read that is running end', async () => {
      const answer = a.hold();
      await read('source:a');
      const { body } = await put('source:a', { enabled: false });
      expect(body).toMatchObject({ enabled: false, isRunning: true });
      answer.resolve([opening('1')]);
      await ended();
      expect((await list())[0]).toMatchObject({
        enabled: false,
        lastRun: { status: 'ok', added: 1 },
      });
    });

    it.each([
      [{}, 'enabled'],
      [{ enabled: 'false' }, 'enabled'],
      [{ enabled: null }, 'enabled'],
      [{ enabled: false, name: 'x' }, 'name'],
    ])('answers 400 to %j and changes nothing', async (sent, field) => {
      const { status, body } = await put('source:a', sent);
      expect(status).toBe(400);
      expect(body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
      expect(JSON.stringify(body)).toContain(field);
      expect((await list())[0].enabled).toBe(true);
    });

    it('answers 404 to a source that it does not know', async () => {
      const { status, body } = await put('source:c', { enabled: false });
      expect(status).toBe(404);
      expect(body).toEqual({
        statusCode: 404,
        error: 'Not Found',
        message: 'No source has the id source:c',
      });
      expect(await database.query('SELECT * FROM source_setting')).toEqual([]);
    });
  });

  describe('POST /sources/:id/runs', () => {
    it('answers 202 at once, and reads in the background', async () => {
      const answer = a.hold();
      const { status, body } = await read('source:a');
      expect(status).toBe(202);
      expect(body).toMatchObject({
        id: 'source:a',
        isRunning: true,
        lastRun: null,
      });
      expect((await list()).map(({ isRunning }) => isRunning)).toEqual([
        true,
        false,
      ]);

      answer.resolve([opening('1')]);
      await ended();
      expect((await list())[0]).toMatchObject({
        isRunning: false,
        lastRun: { status: 'ok', found: 1, added: 1, closed: 0 },
      });
      expect(await runs()).toEqual([
        { id: 'source:a', status: 'ok', isManual: true },
      ]);
      expect(b.reads).toBe(0);
    });

    it('takes the id also when it is encoded', async () => {
      expect((await read('source%3Aa')).status).toBe(202);
    });

    it('starts one read of two requests at once', async () => {
      const answer = a.hold();
      const answers = await Promise.all([read('source:a'), read('source:a')]);
      expect(answers.filter(({ status }) => status === 202)).toHaveLength(1);
      expect(answers.find(({ status }) => status === 409)?.body).toEqual({
        statusCode: 409,
        error: 'Conflict',
        message: 'Another collection is running',
      });
      answer.resolve([]);
      await ended();
      expect(a.reads).toBe(1);
    });

    it('answers 409 while the schedule reads any source', async () => {
      const answer = a.hold();
      const collecting = check();
      await vi.waitFor(() => expect(a.reads).toBe(1));
      expect((await read('source:b')).status).toBe(409);
      expect((await read('source:c')).status).toBe(404);
      answer.resolve([]);
      await collecting;
      expect(b.reads).toBe(1);
    });

    it('answers 409 to a source that is off, also if it was just read', async () => {
      await saveRun('ok', new Date());
      await put('source:a', { enabled: false });
      const { status, body } = await read('source:a');
      expect(status).toBe(409);
      expect(body).toMatchObject({
        message: 'The source source:a is turned off',
      });
      expect(a.reads).toBe(0);
    });

    it.each(['ok', 'failed', 'empty'])(
      'answers 429 with the seconds to wait after a read that was %s',
      async (status) => {
        await saveRun(status, ago(14 * MINUTE_MS));
        const response = await read('source:a');
        expect(response.status).toBe(429);
        const wait = Number(response.headers['retry-after']);
        expect(wait).toBeGreaterThan(30);
        expect(wait).toBeLessThanOrEqual(60);
        expect(response.body).toEqual({
          statusCode: 429,
          error: 'Too Many Requests',
          message: `The source source:a was read less than 15 minutes ago. Try again in ${wait} seconds`,
        });
        expect(a.reads).toBe(0);
        // The other one is not.
        expect((await read('source:b')).status).toBe(202);
      },
    );

    it('reads again after 15 minutes', async () => {
      await saveRun('ok', ago(16 * MINUTE_MS), {
        finishedAt: ago(15 * MINUTE_MS),
      });
      expect((await read('source:a')).status).toBe(202);
      await ended();
      expect(a.reads).toBe(1);
    });

    it('saves a failure as a run, and tells nothing of its error', async () => {
      a.answer = () =>
        Promise.reject(new SourceReadError('source:a', 'secret address'));
      expect((await read('source:a')).status).toBe(202);
      await ended();
      const [source] = await list();
      expect(source.lastRun).toMatchObject({ status: 'failed' });
      expect(JSON.stringify(source)).not.toContain('secret');
      // The schedule still has its three attempts.
      for (let time = 0; time < 5; time++) await check();
      expect(a.reads).toBe(4);
    });

    it('keeps the openings after a sudden zero, however often', async () => {
      a.answer = () => Promise.resolve([opening('1')]);
      await check();
      a.answer = () => Promise.resolve([]);
      for (let time = 0; time < 5; time++) {
        await database.query(
          `UPDATE source_run SET finished_at = now() - interval '15 minutes'`,
        );
        expect((await read('source:a')).status).toBe(202);
        await ended();
      }
      expect((await list())[0]).toMatchObject({
        lastRun: { status: 'empty', closed: 0 },
        failingSince: null,
      });
      expect(await database.query('SELECT closed_at FROM job_opening')).toEqual(
        [{ closed_at: null }],
      );
    });

    it('answers 404 to a source that it does not know', async () => {
      const { status, body } = await read('source:c');
      expect(status).toBe(404);
      expect(body).toMatchObject({ message: 'No source has the id source:c' });
    });

    it('makes the shutdown wait for it and save it', async () => {
      const other = await start();
      // The reads of its start.
      await clean();
      const answer = a.hold();
      const { status } = await server(other)
        .post('/sources/source:a/runs')
        .set('X-Job-Radar', 'panel');
      expect(status).toBe(202);
      let closed = false;
      const closing = other.close().then(() => {
        closed = true;
      });
      // Time enough for a shutdown that does not wait.
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(closed).toBe(false);
      answer.resolve([]);
      await closing;
      expect(await runs()).toContainEqual({
        id: 'source:a',
        status: 'ok',
        isManual: true,
      });
    });
  });

  it('needs the header to change something, and nothing happens', async () => {
    const answers = [
      await server().put('/sources/source:a').send({ enabled: false }),
      await server().post('/sources/source:a/runs'),
    ];
    expect(answers.map(({ status }) => status)).toEqual([403, 403]);
    expect((await list())[0].enabled).toBe(true);
    expect(a.reads).toBe(0);
  });
});
