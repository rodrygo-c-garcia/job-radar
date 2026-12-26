import { inject } from 'vitest';
import './block-network.js';
import './gemini-off.js';
import './no-profile.js';
import './telegram-off.js';

// Runs before each test file, so the app never sees the development database
// nor collects, sends or reads anything private, whatever the settings of the
// developer say.
process.env.POSTGRES_DB = inject('testDatabase');
process.env.COLLECTION_ENABLED = 'false';
