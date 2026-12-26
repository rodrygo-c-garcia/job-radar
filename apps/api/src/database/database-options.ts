import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';

export function databaseOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    // The schema changes only through migrations.
    synchronize: false,
    migrations: [join(import.meta.dirname, 'migrations', '*.{js,ts}')],
  };
}
