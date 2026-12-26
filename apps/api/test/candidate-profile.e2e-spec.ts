import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const examples = join(import.meta.dirname, '../../../config');

describe('candidate profile at start', () => {
  let folder: string;
  let app: INestApplication<Server> | undefined;
  const log = vi.fn();
  const warn = vi.fn();

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'job-radar-profile-'));
    vi.stubEnv('PROFILE_DIR', folder);
    // The settings are read when their module loads, so it loads again.
    vi.resetModules();
    vi.spyOn(Logger.prototype, 'log').mockImplementation(log);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(warn);
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    await rm(folder, { recursive: true });
  });

  async function start(): Promise<INestApplication<Server>> {
    const { startTestApp } = await import('./support/start-test-app.js');
    app = await startTestApp();
    return app;
  }

  async function copyExamples(): Promise<void> {
    for (const name of ['profile', 'cv', 'portfolio']) {
      await copyFile(
        join(examples, `${name}.example.json`),
        join(folder, `${name}.local.json`),
      );
    }
  }

  const about = (calls: unknown[][], text: RegExp) =>
    calls.map(([line]) => String(line)).filter((line) => text.test(line));

  it('works without files and says once that the analysis is off', async () => {
    const running = await start();
    expect(about(warn.mock.calls, /analysis/)).toEqual([
      'The analysis is off: there is no candidate profile',
    ]);
    expect(about(log.mock.calls, /profile is ready/)).toEqual([]);
    const { status } = await request(running.getHttpServer()).get('/health');
    expect(status).toBe(200);
  });

  it('says once that the profile is ready, with its version', async () => {
    await copyExamples();
    await start();
    expect(about(log.mock.calls, /profile is ready/)).toEqual([
      expect.stringMatching(
        /^The candidate profile is ready, version [\da-f]{64}$/,
      ),
    ]);
    expect(about(warn.mock.calls, /analysis/)).toEqual([
      'The analysis is off: GEMINI_API_KEY is not set',
    ]);
  });

  it('starts without the analysis when a file is wrong, and names the field', async () => {
    await copyExamples();
    await writeFile(
      join(folder, 'profile.local.json'),
      '{"target":["hunter2"]}',
    );
    const logged = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    await start();
    const text = logged.mock.calls.flat().join('\n');
    logged.mockRestore();
    expect(text).toMatch(
      /The analysis is off: profile\.local\.json: wrong shape\n +target: /,
    );
    expect(text).not.toMatch(/hunter2/);
  });
});

describe('the other end-to-end suites', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('have no profile, whatever the computer has', async () => {
    const { startTestApp } = await import('./support/start-test-app.js');
    const { GetCandidateProfileUseCase } =
      await import('../src/analysis/application/use-cases/get-candidate-profile.use-case.js');
    const app = await startTestApp();
    try {
      const getProfile = app.get(GetCandidateProfileUseCase, { strict: false });
      expect(await getProfile.execute()).toBeNull();
    } finally {
      await app.close();
    }
  });

  it.each(['', examples, `${examples}/`])(
    'refuse to read the private files (PROFILE_DIR="%s")',
    async (folder) => {
      vi.stubEnv('PROFILE_DIR', folder);
      vi.resetModules();
      const { startTestApp } = await import('./support/start-test-app.js');
      await expect(startTestApp()).rejects.toThrow(
        'Refusing to start: it would read the private files of the candidate',
      );
    },
  );
});
