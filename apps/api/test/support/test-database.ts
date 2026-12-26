import { DataSource } from 'typeorm';
import {
  type DatabaseEnv,
  databaseOptions,
} from '../../src/shared/database/database-options.js';

const TEST_SUFFIX = '_test';
/** PostgreSQL cuts longer names, which could turn one database into another. */
const MAX_NAME_BYTES = 63;

export function testDatabaseName(database: string): string {
  return `${database}${TEST_SUFFIX}`;
}

export function isTestDatabase(database: string): boolean {
  return database.endsWith(TEST_SUFFIX);
}

/** Drops and creates `name`, on the server that `env` points to. */
export async function recreateTestDatabase(
  env: DatabaseEnv,
  name: string,
): Promise<void> {
  if (!isTestDatabase(name)) {
    throw new Error(
      `Refusing to drop "${name}": its name does not end in ${TEST_SUFFIX}`,
    );
  }
  if (Buffer.byteLength(name) > MAX_NAME_BYTES) {
    throw new Error(
      `Refusing to drop "${name}": its name is longer than ${MAX_NAME_BYTES} bytes`,
    );
  }

  // A database cannot drop itself, so this connects to the configured one.
  const server = await new DataSource(databaseOptions(env)).initialize();
  try {
    const quoted = `"${name.replaceAll('"', '""')}"`;
    // FORCE closes connections left by an interrupted run.
    await server.query(`DROP DATABASE IF EXISTS ${quoted} WITH (FORCE)`);
    await server.query(`CREATE DATABASE ${quoted}`);
  } finally {
    await server.destroy();
  }
}
