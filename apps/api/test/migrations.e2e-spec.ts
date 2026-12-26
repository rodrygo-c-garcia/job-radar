import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from './support/start-test-app.js';

const TABLES = [
  'analysis_attempt',
  'discarded_title',
  'job_analysis',
  'job_opening',
  'migrations',
  'notification',
  'source_run',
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
});
