import { inject } from 'vitest';

// Runs before each test file, so the app never sees the development database
// nor collects anything, whatever the settings of the developer say.
process.env.POSTGRES_DB = inject('testDatabase');
process.env.COLLECTION_ENABLED = 'false';

// The sources read the sites with fetch, so none can leave the computer.
globalThis.fetch = () =>
  Promise.reject(new Error('The tests never use the network'));
