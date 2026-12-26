import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env.js';
import { databaseOptions } from './database-options.js';

// Used by the TypeORM CLI. The app connects through DatabaseModule.
export default new DataSource(
  databaseOptions(validateEnv(process.env).DATABASE_URL),
);
