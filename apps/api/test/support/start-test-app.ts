import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { AppModule, settingsModule } from '../../src/app.module.js';
import type { JobSource } from '../../src/collection/application/job-source.js';
import { JOB_SOURCES } from '../../src/collection/collection.module.js';
import type { Env } from '../../src/shared/config/env.js';
import { isTestDatabase } from './test-database.js';

export interface TestAppOptions {
  /** Replace the real sources. Required to start with the collection on. */
  sources?: JobSource[];
}

/**
 * Starts the whole app for an end-to-end suite. The app applies migrations and
 * the suites delete rows, so it only starts on a test database. With the
 * collection on it reads its sources, so it only starts with the ones given.
 */
export async function startTestApp({ sources }: TestAppOptions = {}): Promise<
  INestApplication<Server>
> {
  // Checked before AppModule exists, because creating it already connects.
  const { database, collects } = await configuredSettings();
  if (!isTestDatabase(database)) {
    throw new Error(
      `Refusing to start on "${database}": it is not a test database`,
    );
  }

  if (collects && !sources) {
    throw new Error(
      'Refusing to start: the collection is on and would read the live sites',
    );
  }

  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (sources) builder.overrideProvider(JOB_SOURCES).useValue(sources);
  const module = await builder.compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  await app.init();
  return app;
}

/** What the app itself would use, not only what the environment says. */
async function configuredSettings() {
  const settings = await NestFactory.createApplicationContext(settingsModule, {
    logger: ['error'],
  });
  const config = settings.get<ConfigService<Env, true>>(ConfigService);
  const database = config.get('POSTGRES_DB', { infer: true });
  const collects = config.get('COLLECTION_ENABLED', { infer: true });
  await settings.close();
  return { database, collects };
}
