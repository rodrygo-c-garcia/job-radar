import { join } from 'node:path';

// Imported before the settings load, so no test reads the private files of the
// candidate. Nothing exists there. It wins over the settings of the developer.
process.env.PROFILE_DIR = join(import.meta.dirname, 'no-profile');
process.env.DISPLAY_NAME = '';
