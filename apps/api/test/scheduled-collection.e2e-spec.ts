import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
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
import { COLLECTION_JOB } from '../src/collection/presentation/scheduled-collection.js';
import { ControlledSource } from './support/controlled-source.js';
import { startTestApp } from './support/start-test-app.js';

// Turned on only for this file, before the imports above load the settings.
// startTestApp refuses to start like this without its own sources.
vi.hoisted(() => {
  process.env.COLLECTION_ENABLED = 'true';
});

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

describe('scheduled collection', () => {
  /** Without sources, only to look at the database. */
  let observer: INestApplication;
  let database: DataSource;
  let app: INestApplication<Server> | undefined;
  let a: ControlledSource;
  let b: ControlledSource;
  let c: ControlledSource;

  beforeAll(async () => {
    observer = await startTestApp({ sources: [] });
    database = observer.get(DataSource);
  });

  afterAll(async () => {
    await observer?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM source_run');
    await database.query('DELETE FROM job_opening');
    a = new ControlledSource('source:a');
    b = new ControlledSource('source:b');
    c = new ControlledSource('source:c');
  });

  afterEach(async () => {
    [a, b, c].forEach((source) => source.finish());
    await app?.close();
    app = undefined;
  });

  const reads = () => [a.reads, b.reads, c.reads];

  async function start() {
    app = await startTestApp({ sources: [a, b, c] });
    return app;
  }

  async function saveRun(sourceId: string, startedAt: Date) {
    await database.query(
      `INSERT INTO source_run (source_id, started_at, finished_at, status,
                               found, added, updated, closed, reopened)
       VALUES ($1, $2, $2, 'ok', 0, 0, 0, 0, 0)`,
      [sourceId, startedAt],
    );
  }

  /** Runs saved by the app, in order. Not the ones saved by the test. */
  async function collectedSince(start: Date) {
    const rows: { id: string }[] = await database.query(
      `SELECT source_id AS id FROM source_run
       WHERE finished_at BETWEEN $1 AND now() ORDER BY id`,
      [start],
    );
    return rows.map(({ id }) => id);
  }

  async function storedResults() {
    const rows: { result: string }[] = await database.query(
      `SELECT source_id || ' ' || status AS result FROM source_run ORDER BY id`,
    );
    return rows.map(({ result }) => result);
  }

  it('starts by collecting only the due sources', async () => {
    const before = new Date();
    await saveRun('source:a', new Date(Date.now() - 2 * DAY_MS));
    await saveRun('source:b', new Date(Date.now() - 2 * DAY_MS));
    // In the future, so it is not due even if a scheduled time passes now.
    await saveRun('source:b', new Date(Date.now() + HOUR_MS));
    [a, b, c].forEach((source) => source.finish());
    await start();

    await vi.waitFor(async () => {
      expect(await collectedSince(before)).toEqual(['source:a', 'source:c']);
    });
    expect(reads()).toEqual([1, 0, 1]);
  });

  it('answers while a source is being read', async () => {
    const running = await start();
    await a.started;
    const response = await request(running.getHttpServer()).get('/health');
    expect(response.status).toBe(200);
    expect(reads()).toEqual([1, 0, 0]);
  });

  it('waits for the current source on shutdown and skips the rest', async () => {
    const before = new Date();
    const running = await start();
    await a.started;

    let closed = false;
    const closing = running.close().then(() => {
      closed = true;
    });
    // Time enough for a shutdown that does not wait.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(closed).toBe(false);
    expect(await collectedSince(before)).toEqual([]);

    a.finish();
    await closing;
    expect(await collectedSince(before)).toEqual(['source:a']);
    expect(reads()).toEqual([1, 0, 0]);
  });

  it('looks for due sources every 5 minutes and retries a failed one', async () => {
    const inTheFuture = new Date(Date.now() + HOUR_MS);
    for (const { id } of [a, b, c]) await saveRun(id, inTheFuture);
    [a, b, c].forEach((source) => source.finish());
    const running = await start();
    // Time enough for the check of the start, which finds nothing due.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(reads()).toEqual([0, 0, 0]);

    const job = running.get(SchedulerRegistry).getCronJob(COLLECTION_JOB);
    const times = job.nextDates(3).map((date) => date.toMillis());
    expect(times.map((time) => time % (5 * MINUTE_MS))).toEqual([0, 0, 0]);
    expect((times[2] ?? 0) - (times[0] ?? 0)).toBe(10 * MINUTE_MS);

    // Without history every source is due.
    await database.query('DELETE FROM source_run');
    vi.spyOn(a, 'fetchOpenings').mockRejectedValueOnce(new Error('no network'));
    await job.fireOnTick();
    const firstCheck = ['source:a failed', 'source:b ok', 'source:c ok'];
    await vi.waitFor(async () => {
      expect(await storedResults()).toEqual(firstCheck);
    });

    await vi.waitFor(async () => {
      await job.fireOnTick();
      expect(await storedResults()).toEqual([...firstCheck, 'source:a ok']);
    });
  });

  it('keeps answering when the run history cannot be saved', async () => {
    const before = new Date();
    const running = await start();
    await a.started;
    // PostgreSQL refuses only the runs of the first source.
    await database.query(
      `ALTER TABLE source_run ADD CONSTRAINT ck_test
       CHECK (source_id <> 'source:a') NOT VALID`,
    );
    try {
      [a, b, c].forEach((source) => source.finish());
      await vi.waitFor(async () => {
        expect(await collectedSince(before)).toEqual(['source:b', 'source:c']);
      });
    } finally {
      await database.query('ALTER TABLE source_run DROP CONSTRAINT ck_test');
    }
    const response = await request(running.getHttpServer()).get('/health');
    expect(response.status).toBe(200);
  });
});
