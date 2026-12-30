import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
import type { CollectedOpening } from '../src/collection/application/ports/job-source.port.js';
import { SourceReader } from '../src/collection/application/source-reader.js';
import { CollectSourceUseCase } from '../src/collection/application/use-cases/collect-source.use-case.js';
import { CollectSourcesUseCase } from '../src/collection/application/use-cases/collect-sources.use-case.js';
import { SourceSettingOrmEntity } from '../src/collection/infrastructure/persistence/source-setting.orm-entity.js';
import { SourceRunOrmEntity } from '../src/collection/infrastructure/persistence/source-run.orm-entity.js';
import { TypeOrmSourceSettingRepository } from '../src/collection/infrastructure/persistence/typeorm-source-setting.repository.js';
import { TypeOrmSourceRunRepository } from '../src/collection/infrastructure/persistence/typeorm-source-run.repository.js';
import { CollectionLogger } from '../src/collection/infrastructure/collection-logger.js';
import { CountOpenOpeningsUseCase } from '../src/openings/application/use-cases/count-open-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../src/openings/application/use-cases/register-openings.use-case.js';
import { OpeningOrmEntity } from '../src/openings/infrastructure/persistence/opening.orm-entity.js';
import { TypeOrmOpeningRepository } from '../src/openings/infrastructure/persistence/typeorm-opening.repository.js';
import type { Env } from '../src/shared/config/env.js';
import {
  type DatabaseEnv,
  databaseOptions,
} from '../src/shared/database/database-options.js';
import { SilentProxy } from './support/silent-proxy.js';
import { startTestApp } from './support/start-test-app.js';

/** Like the real limits, but short enough to wait for them. */
const SHORT_LIMITS = { connectMs: 500, statementMs: 300, silenceMs: 600 };

const OPENING: CollectedOpening = {
  sourceId: 'source:a',
  externalId: '1',
  title: 'DESARROLLADOR DE SOFTWARE',
  company: 'Empresa Inventada',
  location: 'COCHABAMBA',
  country: 'BO',
  remote: false,
  description: 'Texto inventado.',
  postedAt: new Date('2026-03-01T12:00:00Z'),
  closesAt: null,
  url: 'https://example.com/1',
};

describe('time limits of PostgreSQL', () => {
  let app: INestApplication;
  let database: DataSource;
  let env: DatabaseEnv;
  let proxy: SilentProxy;
  /** Reaches the test database through the proxy, with the short limits. */
  let limited: DataSource;

  beforeAll(async () => {
    app = await startTestApp();
    database = app.get(DataSource);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    env = {
      POSTGRES_HOST: config.get('POSTGRES_HOST', { infer: true }),
      POSTGRES_PORT: config.get('POSTGRES_PORT', { infer: true }),
      POSTGRES_USER: config.get('POSTGRES_USER', { infer: true }),
      POSTGRES_PASSWORD: config.get('POSTGRES_PASSWORD', { infer: true }),
      POSTGRES_DB: config.get('POSTGRES_DB', { infer: true }),
    };
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM source_run');
    await database.query('DELETE FROM job_opening');
    proxy = new SilentProxy({
      host: env.POSTGRES_HOST,
      port: env.POSTGRES_PORT,
    });
    limited = new DataSource({
      ...databaseOptions(
        {
          ...env,
          POSTGRES_HOST: '127.0.0.1',
          POSTGRES_PORT: await proxy.listen(),
        },
        SHORT_LIMITS,
      ),
      entities: [OpeningOrmEntity, SourceRunOrmEntity, SourceSettingOrmEntity],
    });
  });

  afterEach(async () => {
    if (limited.isInitialized) await limited.destroy();
    await proxy.close();
  });

  it('apply to the app, with time enough for a migration', async () => {
    expect(await database.query('SHOW statement_timeout')).toEqual([
      { statement_timeout: '30s' },
    ]);
  });

  it('stop a connection that nobody answers', async () => {
    proxy.goSilent();
    await expect(limited.initialize()).rejects.toThrow(/timeout/);
  });

  it('turn a registration that waits too long into a failed run', async () => {
    await limited.initialize();
    const openings = new TypeOrmOpeningRepository(
      limited.getRepository(OpeningOrmEntity),
    );
    const runs = new TypeOrmSourceRunRepository(
      limited.getRepository(SourceRunOrmEntity),
    );
    const settings = new TypeOrmSourceSettingRepository(
      limited.getRepository(SourceSettingOrmEntity),
    );
    const now = () => new Date();
    const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const reporter = new CollectionLogger(logger);
    const collectSources = new CollectSourcesUseCase(
      [
        {
          id: 'source:a',
          name: 'a.example.com',
          country: 'BO',
          fetchOpenings: () => Promise.resolve([OPENING]),
        },
      ],
      new SourceReader(
        new CollectSourceUseCase(
          new RegisterOpeningsUseCase(openings),
          new CountOpenOpeningsUseCase(openings),
          runs,
          settings,
          now,
        ),
        reporter,
        now,
      ),
      runs,
      settings,
      reporter,
      now,
    );

    const blocker = database.createQueryRunner();
    await blocker.startTransaction();
    try {
      await blocker.query('LOCK TABLE job_opening IN SHARE MODE');
      await collectSources.execute();
    } finally {
      await blocker.rollbackTransaction();
      await blocker.release();
    }
    expect(logger.error).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^source:a failed: .*statement timeout$/),
      expect.any(String),
    );
    expect(await database.query('SELECT status FROM source_run')).toEqual([
      { status: 'failed' },
    ]);

    // Nothing is left locked: the next check registers the opening.
    await collectSources.execute();
    expect(logger.log).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^source:a ok: found 1, new 1/),
    );
  });

  it('drop a silent connection, never to use it again', async () => {
    await limited.initialize();
    const transaction = limited.transaction(async (manager) => {
      await manager.query('SELECT 1');
      proxy.goSilent();
      await manager.query('SELECT 2');
    });
    await expect(transaction).rejects.toThrow(
      'PostgreSQL did not answer in 0.6 s',
    );

    proxy.recover();
    expect(await limited.query('SELECT 3 AS answer')).toEqual([{ answer: 3 }]);
  });
});
