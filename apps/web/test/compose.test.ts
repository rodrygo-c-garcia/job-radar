import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, it } from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * The real compose file in a project of its own, with invented settings, its
 * own ports and none of the private files. It never reaches Cloudflare.
 */
const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'job-radar-'));
const settings = join(folder, 'trial.settings');
const override = join(folder, 'override.yml');

function compose(...args: string[]) {
  return spawnSync(
    'docker',
    [
      ...['compose', '--env-file', settings, '-p', 'job-radar-compose-test'],
      ...['-f', 'compose.yml', '-f', override, '--profile', 'tunnel', ...args],
    ],
    { cwd: REPOSITORY, encoding: 'utf8' },
  );
}

before(() => {
  writeFileSync(
    settings,
    [
      ...['POSTGRES_USER=trial', 'POSTGRES_PASSWORD=trial'],
      ...['POSTGRES_DB=trial', 'POSTGRES_PORT=4392', 'PORT=4393'],
      ...['WEB_PORT=4394', 'COLLECTION_ENABLED=false', 'TUNNEL_TOKEN=', ''],
    ].join('\n'),
  );
  writeFileSync(
    override,
    [
      ...['services:', '  api:', `    env_file: !override ['${settings}']`],
      ...['    volumes: !override []', ''],
    ].join('\n'),
  );
});

after(() => {
  compose('down', '-v', '--rmi', 'local');
  rmSync(folder, { recursive: true });
});

it('without a token starts the panel, but not the tunnel, and says why', () => {
  const { status } = compose('up', '-d', '--build');
  assert.equal(status, 1);
  const running = compose('ps', '--status', 'running', '--services').stdout;
  assert.deepEqual(running.trim().split('\n').toSorted(), ['api', 'db', 'web']);
  const { stdout, stderr } = compose('logs', 'tunnel-token-required');
  assert.match(stdout + stderr, /TUNNEL_TOKEN is empty/);
});
