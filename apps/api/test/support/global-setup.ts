// Before anything that loads the settings.
import './gemini-off.js';
import './telegram-off.js';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { TestProject } from 'vitest/node';
import { settingsModule } from '../../src/app.module.js';
import type { Env } from '../../src/shared/config/env.js';
import { recreateTestDatabase, testDatabaseName } from './test-database.js';

declare module 'vitest' {
  interface ProvidedContext {
    testDatabase: string;
  }
}

/** Gives each run an empty database, separate from the development one. */
export default async function setup(project: TestProject): Promise<void> {
  const settings = await NestFactory.createApplicationContext(settingsModule, {
    logger: ['error'],
  });
  const config = settings.get<ConfigService<Env, true>>(ConfigService);
  const env = {
    POSTGRES_HOST: config.get('POSTGRES_HOST', { infer: true }),
    POSTGRES_PORT: config.get('POSTGRES_PORT', { infer: true }),
    POSTGRES_USER: config.get('POSTGRES_USER', { infer: true }),
    POSTGRES_PASSWORD: config.get('POSTGRES_PASSWORD', { infer: true }),
    POSTGRES_DB: config.get('POSTGRES_DB', { infer: true }),
  };
  await settings.close();

  const testDatabase = testDatabaseName(env.POSTGRES_DB);
  await recreateTestDatabase(env, testDatabase);
  project.provide('testDatabase', testDatabase);
}
