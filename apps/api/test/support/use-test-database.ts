import { inject } from 'vitest';

// Runs before each test file, so the app never sees the development database.
process.env.POSTGRES_DB = inject('testDatabase');
