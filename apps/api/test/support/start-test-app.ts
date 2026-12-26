import type { Server } from 'node:http';
import { resolve } from 'node:path';
import type { INestApplication, Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { GEMINI_FETCH } from '../../src/analysis/analysis.module.js';
import { AppModule, settingsModule } from '../../src/app.module.js';
import {
  JOB_SOURCES,
  type JobSource,
} from '../../src/collection/application/ports/job-source.port.js';
import { TELEGRAM_FETCH } from '../../src/notifications/notifications.module.js';
import { DEFAULT_PROFILE_DIR, type Env } from '../../src/shared/config/env.js';
import { isTestDatabase } from './test-database.js';

export interface TestAppOptions {
  /** Replace the real sources. Required to start with the collection on. */
  sources?: JobSource[];
  /** Replaces the requests to Telegram. Required to start with the alerts on. */
  telegram?: typeof fetch;
  /** Replaces the requests to Gemini. Required to start with its key set. */
  gemini?: typeof fetch;
  /** Added to the ones of the app. */
  controllers?: Type[];
}

/**
 * Starts the whole app for an end-to-end suite. The app applies migrations and
 * the suites delete rows, so it only starts on a test database. With the
 * collection on it reads its sources, so it only starts with the ones given,
 * and with the alerts or the AI on it only starts with a false Telegram or
 * Gemini. It never starts with the private files of the candidate.
 */
export async function startTestApp({
  sources,
  telegram,
  gemini,
  controllers,
}: TestAppOptions = {}): Promise<INestApplication<Server>> {
  // Checked before AppModule exists, because creating it already connects.
  const { database, collects, alerts, asksGemini, profileDir } =
    await configuredSettings();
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

  if (alerts && !telegram) {
    throw new Error(
      'Refusing to start: the alerts are on and would reach a real chat',
    );
  }

  if (asksGemini && !gemini) {
    throw new Error(
      'Refusing to start: the key of Gemini is set and would spend its credits',
    );
  }

  if (resolve(profileDir) === DEFAULT_PROFILE_DIR) {
    throw new Error(
      'Refusing to start: it would read the private files of the candidate',
    );
  }

  const builder = Test.createTestingModule({
    imports: [AppModule],
    controllers,
  });
  if (sources) builder.overrideProvider(JOB_SOURCES).useValue(sources);
  if (telegram) builder.overrideProvider(TELEGRAM_FETCH).useValue(telegram);
  if (gemini) builder.overrideProvider(GEMINI_FETCH).useValue(gemini);
  const module = await builder.compile();
  const app = module.createNestApplication<INestApplication<Server>>();
  try {
    await app.init();
  } catch (error) {
    // Nobody else can close it, and it is already connected.
    await app.close();
    throw error;
  }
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
  const alerts = config.get('TELEGRAM_BOT_TOKEN', { infer: true }) !== '';
  const asksGemini = config.get('GEMINI_API_KEY', { infer: true }) !== '';
  const profileDir = config.get('PROFILE_DIR', { infer: true });
  await settings.close();
  return { database, collects, alerts, asksGemini, profileDir };
}
