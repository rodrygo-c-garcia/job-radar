import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import {
  recreateTestDatabase,
  testDatabaseName,
} from './support/test-database.js';

describe('database of the end-to-end tests', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Checked before the app connects and applies migrations.
    expect(process.env.POSTGRES_DB).toMatch(/_test$/);
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('is not the development one', async () => {
    const rows: unknown = await app
      .get(DataSource)
      .query('SELECT current_database() AS name');
    expect(rows).toEqual([{ name: expect.stringMatching(/_test$/) }]);
  });
});

describe('recreateTestDatabase', () => {
  // Nothing listens there, so a broken check could not drop anything.
  const nowhere = {
    POSTGRES_HOST: '127.0.0.1',
    POSTGRES_PORT: 1,
    POSTGRES_USER: 'nobody',
    POSTGRES_PASSWORD: 'nothing',
    POSTGRES_DB: 'nowhere',
  };

  it.each(['job_radar', 'job_radar_test_old', ''])(
    'refuses to drop "%s"',
    async (name) => {
      await expect(recreateTestDatabase(nowhere, name)).rejects.toThrow(
        `Refusing to drop "${name}"`,
      );
    },
  );

  it('refuses a name that PostgreSQL would cut', async () => {
    const name = testDatabaseName('a'.repeat(63));
    await expect(recreateTestDatabase(nowhere, name)).rejects.toThrow(
      /Refusing to drop .* longer than 63 bytes/,
    );
  });
});
