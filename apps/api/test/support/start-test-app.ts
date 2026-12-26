import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { AppModule, settingsModule } from '../../src/app.module.js';
import type { Env } from '../../src/shared/config/env.js';
import { isTestDatabase } from './test-database.js';

/**
 * Starts the whole app for an end-to-end suite. The app applies migrations and
 * the suites delete rows, so it only starts on a test database.
 */
export async function startTestApp(): Promise<INestApplication<Server>> {
  // Checked before AppModule exists, because creating it already connects.
  const database = await configuredDatabase();
  if (!isTestDatabase(database)) {
    throw new Error(
      `Refusing to start on "${database}": it is not a test database`,
    );
  }

  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  await app.init();
  return app;
}

/** The name the app itself would use, not only what the environment says. */
async function configuredDatabase(): Promise<string> {
  const settings = await NestFactory.createApplicationContext(settingsModule, {
    logger: ['error'],
  });
  const config = settings.get<ConfigService<Env, true>>(ConfigService);
  const database = config.get('POSTGRES_DB', { infer: true });
  await settings.close();
  return database;
}
