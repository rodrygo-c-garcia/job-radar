import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { startTestApp } from './support/start-test-app.js';
import {
  recreateTestDatabase,
  testDatabaseName,
} from './support/test-database.js';

describe('database of the end-to-end tests', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await startTestApp();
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

describe('startTestApp', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each(['job_radar', 'job_radar_test_old'])(
    'refuses to start on "%s"',
    async (name) => {
      // Nothing listens there, so a broken check could not write anything.
      vi.stubEnv('POSTGRES_HOST', '127.0.0.1');
      vi.stubEnv('POSTGRES_PORT', '1');
      vi.stubEnv('POSTGRES_DB', name);
      // The settings are read when their module loads, so it loads again.
      vi.resetModules();
      const reloaded = await import('./support/start-test-app.js');

      await expect(reloaded.startTestApp()).rejects.toThrow(
        `Refusing to start on "${name}"`,
      );
    },
  );

  it('refuses to collect the real sources', async () => {
    vi.stubEnv('COLLECTION_ENABLED', 'true');
    vi.resetModules();
    const reloaded = await import('./support/start-test-app.js');

    await expect(reloaded.startTestApp()).rejects.toThrow(
      'Refusing to start: the collection is on and would read the live sites',
    );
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
