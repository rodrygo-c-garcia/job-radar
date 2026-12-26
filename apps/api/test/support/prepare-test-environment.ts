import { inject } from 'vitest';
import './block-network.js';
import './telegram-off.js';

// Runs before each test file, so the app never sees the development database
// nor collects or sends anything, whatever the settings of the developer say.
process.env.POSTGRES_DB = inject('testDatabase');
process.env.COLLECTION_ENABLED = 'false';
