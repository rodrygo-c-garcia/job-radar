import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AddOpeningHasPostedAt1798318800000 } from '../src/shared/database/migrations/1798318800000-add-opening-has-posted-at.js';
import { AddSourceRunIsManual1798311600000 } from '../src/shared/database/migrations/1798311600000-add-source-run-is-manual.js';
import { CreateOpeningMark1798308000000 } from '../src/shared/database/migrations/1798308000000-create-opening-mark.js';
import { AddOpeningAcceptedFrom1798322400000 } from '../src/shared/database/migrations/1798322400000-add-opening-accepted-from.js';
import { startTestApp } from './support/start-test-app.js';

const TABLES = [
  'analysis_attempt',
  'discarded_title',
  'job_analysis',
  'job_opening',
  'migrations',
  'notification',
  'opening_mark',
  'source_run',
  'source_setting',
];

describe('migrations', () => {
  let app: INestApplication;
  let database: DataSource;

  beforeAll(async () => {
    app = await startTestApp();
    database = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function tables() {
    const rows: { name: string }[] = await database.query(
      `SELECT table_name AS name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`,
    );
    return rows.map(({ name }) => name);
  }

  /** What TypeORM would change to make the tables match the entities. */
  async function pendingChanges() {
    const changes = await database.driver.createSchemaBuilder().log();
    return changes.upQueries.map(({ query }) => query);
  }

  it('create the tables that the entities describe', async () => {
    expect(await tables()).toEqual(TABLES);
    expect(await pendingChanges()).toEqual([]);
  });

  it('can be reverted and applied again', async () => {
    const applied = database.migrations.length;
    for (let left = applied; left > 0; left--) {
      await database.undoLastMigration();
    }
    expect(await tables()).toEqual(['migrations']);

    expect(await database.runMigrations()).toHaveLength(applied);
    expect(await tables()).toEqual(TABLES);
    expect(await pendingChanges()).toEqual([]);
  });

  it('say that the runs stored before belong to the schedule', async () => {
    await database.query('DELETE FROM source_run');
    const migration = new AddSourceRunIsManual1798311600000();
    const runner = database.createQueryRunner();
    try {
      await migration.down(runner);
      await database.query(`
        INSERT INTO source_run (source_id, started_at, finished_at, status,
                                found, added, updated, closed, reopened)
        VALUES ('source:a', now(), now(), 'ok', 7, 1, 2, 3, 4)`);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    expect(await pendingChanges()).toEqual([]);
    expect(
      await database.query('SELECT found, is_manual FROM source_run'),
    ).toEqual([{ found: 7, is_manual: false }]);
    await database.query('DELETE FROM source_run');
  });

  it('add the marks without changing a stored opening, and back', async () => {
    await database.query('DELETE FROM job_opening');
    await database.query(`
      INSERT INTO job_opening (source_id, external_id, title, company, location,
        country, remote, description, posted_at, url, topic, accepted_place,
        first_seen_at)
      VALUES ('source:a', '1', 'QA', 'Empresa Inventada', 'Oruro', 'BO', false,
        'Texto', now(), 'https://example.com/1', 'qa', false, now())`);
    const stored = (): Promise<unknown> =>
      database.query('SELECT *, xmin FROM job_opening');
    const before = await stored();
    const migration = new CreateOpeningMark1798308000000();
    const runner = database.createQueryRunner();
    try {
      await migration.down(runner);
      expect(await tables()).toEqual(
        TABLES.filter((name) => name !== 'opening_mark'),
      );
      expect(await stored()).toEqual(before);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    expect(await tables()).toEqual(TABLES);
    expect(await pendingChanges()).toEqual([]);
    expect(await stored()).toEqual(before);
  });

  it('add who is accepted as not said, without changing the rest, and back', async () => {
    await database.query('DELETE FROM job_opening');
    const stored = (): Promise<object[]> =>
      database.query('SELECT * FROM job_opening ORDER BY id');
    const migration = new AddOpeningAcceptedFrom1798322400000();
    const runner = database.createQueryRunner();
    try {
      await migration.down(runner);
      await database.query(`
        INSERT INTO job_opening (source_id, external_id, title, company,
          location, country, remote, description, posted_at, url, topic,
          accepted_place, first_seen_at)
        VALUES
          ('source:a', '1', 'QA', 'Empresa Inventada', 'LATAM', 'BO', true,
            'Texto', now(), 'https://example.com/1', 'qa', true, now()),
          ('source:a', '2', 'QA', 'Empresa Inventada', 'Mexico / Remote', 'MX',
            true, 'Texto', now(), 'https://example.com/2', 'qa', false, now())`);
      const before = await stored();
      await migration.up(runner);
      expect(await stored()).toEqual(
        before.map((row) => ({ ...row, accepted_from: null })),
      );
      await database.query(`UPDATE job_opening SET accepted_from = '{CL,PE}'`);
      await migration.down(runner);
      expect(await stored()).toEqual(before);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    expect(await pendingChanges()).toEqual([]);
    await database.query('DELETE FROM job_opening');
  });

  it('tell which stored dates are of the source, without changing them', async () => {
    await database.query('DELETE FROM job_opening');
    const found = '2026-12-26T23:41:26.482Z';
    // The time of the read, as the ones without a date were stored.
    const read = '2026-12-26T23:41:28.035Z';
    const rows: [string, string, string, boolean][] = [
      ['evaluar:bnb', '2026-12-26T22:44:18.000Z', 'Texto', true],
      ['workable:jalasoft', '2026-12-08T04:00:00.000Z', 'Texto', true],
      ['trabajito', '2026-12-17T03:11:56.000Z', 'Texto', true],
      ['datec', '2026-12-04T19:04:49.000Z', '', true],
      ['freshteam:tugerente', '2026-03-05T16:59:34.000Z', 'Texto', true],
      ['contably', '2026-09-01T04:00:00.000Z', 'Texto', true],
      ['indatta', '2026-12-20T04:00:00.000Z', 'Texto', true],
      ['freshteam:tugerente', read, '', false],
      ['contably', read, 'Texto', false],
      ['indatta', read, 'Texto', false],
      ['assuresoft', read, 'Texto', false],
      ['salamanca', read, 'Texto', false],
      // It can be the one of the last change.
      ['greenhouse:some', '2026-12-10T20:56:09.000Z', 'Texto', false],
    ];
    const stored = (): Promise<object[]> =>
      database.query('SELECT * FROM job_opening ORDER BY id');
    const migration = new AddOpeningHasPostedAt1798318800000();
    const runner = database.createQueryRunner();
    try {
      await migration.down(runner);
      for (const [index, [source, postedAt, text]] of rows.entries()) {
        await database.query(
          `INSERT INTO job_opening (source_id, external_id, title, company,
             location, country, remote, description, posted_at, url, topic,
             accepted_place, first_seen_at)
           VALUES ($1, $2, 'QA', 'Empresa Inventada', 'Oruro', 'BO', false, $3,
             $4, 'https://example.com/1', 'qa', false, $5)`,
          [source, `${index}`, text, postedAt, found],
        );
      }
      const before = await stored();
      await migration.up(runner);
      expect(await stored()).toEqual(
        before.map((row, index) => ({
          ...row,
          has_posted_at: rows[index]?.[3],
        })),
      );
      await migration.down(runner);
      expect(await stored()).toEqual(before);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    expect(await pendingChanges()).toEqual([]);
    await database.query('DELETE FROM job_opening');
  });
});
