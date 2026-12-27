import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';

// Node runs this file as it is. Vite loads the rest, because Node alone does not
// find the TypeScript files of the API, imported as .js, nor the ones of the
// portfolio, imported without extension.

const USAGE = 'Use: pnpm profile:refresh [folder] [--write]';
const root = join(import.meta.dirname, '../../..');

/** Silent, because its log quotes the file that fails. */
async function load<T>(path: string): Promise<T> {
  return (await runnerImport<T>(path, { logLevel: 'silent' })).module;
}

function readOptions(): { folder: string; write: boolean } {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { write: { type: 'boolean', default: false } },
    });
    if (positionals.length > 1)
      throw new Error('There is more than one folder');
    return {
      folder: positionals[0] ?? '../my_portafolio',
      write: values.write,
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason}\n${USAGE}`);
  }
}

try {
  const { folder, write } = readOptions();
  const { refreshProfile } = await load<
    typeof import('../src/analysis/infrastructure/profile-refresh/refresh-profile.js')
  >(
    join(
      root,
      'apps/api/src/analysis/infrastructure/profile-refresh/refresh-profile.ts',
    ),
  );
  await refreshProfile({
    // Relative to the root, whatever the folder where pnpm runs this.
    portfolioFolder: resolve(root, folder),
    configFolder: resolve(root, process.env.PROFILE_DIR || 'config'),
    write,
    loadCases: async (path) => (await load<{ cases?: unknown }>(path)).cases,
    print: (line) => console.log(line),
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
