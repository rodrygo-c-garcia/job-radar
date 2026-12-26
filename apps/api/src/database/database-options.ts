import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import type { Env } from '../shared/config/env.js';

export type DatabaseEnv = Pick<
  Env,
  | 'POSTGRES_HOST'
  | 'POSTGRES_PORT'
  | 'POSTGRES_USER'
  | 'POSTGRES_PASSWORD'
  | 'POSTGRES_DB'
>;

export function databaseOptions(env: DatabaseEnv): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    username: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    database: env.POSTGRES_DB,
    // The schema changes only through migrations.
    synchronize: false,
    migrations: [join(import.meta.dirname, 'migrations', '*.{js,ts}')],
  };
}
