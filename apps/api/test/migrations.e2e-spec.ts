import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AddSourceRunIsManual1798311600000 } from '../src/shared/database/migrations/1798311600000-add-source-run-is-manual.js';
import { CreateOpeningMark1798308000000 } from '../src/shared/database/migrations/1798308000000-create-opening-mark.js';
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
});
