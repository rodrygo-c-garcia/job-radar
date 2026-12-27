import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  type CollectedOpening,
  SourceReadError,
} from '../src/collection/application/ports/job-source.port.js';
import { CollectSourceUseCase } from '../src/collection/application/use-cases/collect-source.use-case.js';
import { FindFirstOkRunsUseCase } from '../src/collection/application/use-cases/find-first-ok-runs.use-case.js';
import { startTestApp } from './support/start-test-app.js';

function collected(
  externalId: string,
  changes: Partial<CollectedOpening> = {},
): CollectedOpening {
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
    ...changes,
  };
}

describe('CollectSourceUseCase with PostgreSQL', () => {
  let app: INestApplication;
  let database: DataSource;
  let collectSource: CollectSourceUseCase;

  beforeAll(async () => {
    app = await startTestApp();
    database = app.get(DataSource);
    collectSource = app.get(CollectSourceUseCase, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM source_run');
    await database.query('DELETE FROM job_opening');
  });

  function collect(answer: CollectedOpening[] | Error, id = 'source:a') {
    return collectSource.execute({
      id,
      fetchOpenings: () =>
        answer instanceof Error
          ? Promise.reject(answer)
          : Promise.resolve(answer),
    });
  }

  function storedRuns(): Promise<unknown> {
    return database.query(
      `SELECT source_id AS "sourceId", started_at AS "startedAt",
              finished_at AS "finishedAt", status, found, added, updated,
              closed, reopened, error, is_manual AS "isManual"
       FROM source_run ORDER BY id`,
    );
  }

  async function openIds() {
    const rows: { id: string }[] = await database.query(
      `SELECT external_id AS id FROM job_opening
       WHERE closed_at IS NULL ORDER BY external_id`,
    );
    return rows.map(({ id }) => id);
  }

  it('keeps every field of each run', async () => {
    const before = Date.now();
    const first = await collect([collected('1'), collected('2')]);
    const second = await collect([collected('1'), collected('3')]);
    const third = await collect([collected('2')]);
    const failed = await collect(new SourceReadError('source:a', 'HTTP 503'));

    expect(first).toMatchObject({ firstOk: true, incident: null });
    expect(first.added.map(({ externalId }) => externalId)).toEqual(['1', '2']);
    expect(first.run.startedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(second.run).toMatchObject({ added: 1, updated: 1, closed: 1 });
    expect(third.run).toMatchObject({ found: 1, closed: 2, reopened: 1 });
    expect(failed.run.error).toBe('source:a: HTTP 503');
    expect(await storedRuns()).toEqual(
      [first, second, third, failed].map(({ run }) => run),
    );
  });

  it('follows a source from its first run to its recovery', async () => {
    const broken = new SourceReadError('source:a', 'HTTP 503');
    const answers = [
      broken,
      [collected('1'), collected('2')],
      [],
      broken,
      [],
      [],
      [],
      [collected('1')],
    ];
    const results: unknown[] = [];
    for (const answer of answers) {
      const { run, firstOk, incident } = await collect(answer);
      results.push([run.status, firstOk, incident, await openIds()]);
    }

    expect(results).toEqual([
      ['failed', false, 'started', []],
      ['ok', true, 'ended', ['1', '2']],
      ['empty', false, 'started', ['1', '2']],
      ['failed', false, null, ['1', '2']],
      ['empty', false, null, ['1', '2']],
      ['empty', false, null, ['1', '2']],
      ['ok', false, 'ended', []],
      ['ok', false, null, ['1']],
    ]);
  });

  it('counts the zeros again after a recovery', async () => {
    const answers = [[collected('1')], [], [], [], [collected('1')], []];
    const statuses: string[] = [];
    for (const answer of answers) {
      statuses.push((await collect(answer)).run.status);
    }
    expect(statuses).toEqual(['ok', 'empty', 'empty', 'empty', 'ok', 'empty']);
    expect(await openIds()).toEqual(['1']);
  });

  it('saves a failed run when PostgreSQL rejects an opening', async () => {
    await collect([collected('1')]);

    const { run, added } = await collect([
      collected('2'),
      collected('3', { description: 'a\u0000b' }),
    ]);
    expect(run).toMatchObject({ status: 'failed', found: 2, added: 0 });
    expect(run.error).toMatch(/invalid byte sequence/);
    expect(added).toEqual([]);
    expect(await storedRuns()).toHaveLength(2);
    expect(await openIds()).toEqual(['1']);
  });

  it('tells when each source had its first ok run', async () => {
    const findFirstOkRuns = app.get(FindFirstOkRunsUseCase, { strict: false });
    expect(await findFirstOkRuns.execute()).toEqual(new Map());

    await collect(new SourceReadError('source:a', 'HTTP 503'));
    const firstOfA = await collect([collected('1')]);
    const firstOfB = await collect([], 'source:b');
    await collect([collected('1'), collected('2')]);
    await collect(new SourceReadError('source:c', 'HTTP 503'), 'source:c');

    expect(await findFirstOkRuns.execute()).toEqual(
      new Map([
        ['source:a', firstOfA.run.startedAt],
        ['source:b', firstOfB.run.startedAt],
      ]),
    );
    // The openings of that run have the same time, to the millisecond.
    expect(firstOfA.added[0]?.firstSeenAt).toEqual(firstOfA.run.startedAt);
  });

  it('keeps the history of each source apart', async () => {
    await collect(new SourceReadError('source:a', 'HTTP 503'));
    expect(await collect([], 'source:b')).toMatchObject({
      firstOk: true,
      incident: null,
    });
    expect(await collect([])).toMatchObject({
      firstOk: true,
      incident: 'ended',
    });
  });
});
