import { Socket } from 'node:net';
import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import type { Env } from '../config/env.js';

export type DatabaseEnv = Pick<
  Env,
  | 'POSTGRES_HOST'
  | 'POSTGRES_PORT'
  | 'POSTGRES_USER'
  | 'POSTGRES_PASSWORD'
  | 'POSTGRES_DB'
>;

/**
 * How long to wait for PostgreSQL before failing, so nothing hangs. The table
 * is small: a migration or a wait for a lock takes much less.
 */
const DATABASE_LIMITS = {
  /** To open a connection, or to get a free one. */
  connectMs: 10_000,
  /** For one statement, with its wait for locks. PostgreSQL cancels it. */
  statementMs: 30_000,
  /**
   * Without a single byte on a connection in use. Longer than a statement, so
   * it only passes when PostgreSQL or the network stopped working.
   */
  silenceMs: 35_000,
};

export function databaseOptions(
  env: DatabaseEnv,
  limits = DATABASE_LIMITS,
): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    username: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    database: env.POSTGRES_DB,
    connectTimeoutMS: limits.connectMs,
    // These two go to the driver as they are.
    extra: {
      statement_timeout: limits.statementMs,
      stream: () => socketWithLimit(limits.silenceMs),
    },
    // The schema changes only through migrations.
    synchronize: false,
    migrations: [join(import.meta.dirname, 'migrations', '*.{js,ts}')],
  };
}

/**
 * Closes the connection when it is silent for too long. The `query_timeout` of
 * the driver keeps it instead, maybe with a transaction that never ended, and
 * the next query would use it. Free connections are closed long before this.
 */
function socketWithLimit(silenceMs: number): Socket {
  const socket = new Socket();
  return socket.setTimeout(silenceMs, () => {
    socket.destroy(
      new Error(`PostgreSQL did not answer in ${silenceMs / 1000} s`),
    );
  });
}
