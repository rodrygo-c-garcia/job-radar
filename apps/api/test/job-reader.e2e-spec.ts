import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobReader } from '../src/analysis/application/ports/job-reader.port.js';

const examples = join(import.meta.dirname, '../../../config');

describe('reader of jobs', () => {
  let folder: string;
  let app: INestApplication<Server> | undefined;
  const gemini = vi.fn<typeof fetch>(async () =>
    Response.json(
      { error: { code: 'api_error', message: 'Invented' } },
      { status: 500 },
    ),
  );

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'job-radar-reader-'));
    vi.stubEnv('PROFILE_DIR', folder);
    vi.stubEnv('GEMINI_API_KEY', 'invented-key');
    vi.stubEnv('GEMINI_MODEL', 'some-model');
    // The settings are read when their module loads, so it loads again.
    vi.resetModules();
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.clearAllMocks();
    await rm(folder, { recursive: true });
  });

  async function startReader() {
    const { startTestApp } = await import('./support/start-test-app.js');
    const { JOB_READER } =
      await import('../src/analysis/application/ports/job-reader.port.js');
    const { GetCandidateProfileUseCase } =
      await import('../src/analysis/application/use-cases/get-candidate-profile.use-case.js');
    const { SchedulerRegistry } = await import('@nestjs/schedule');
    app = await startTestApp({ gemini });
    // Its own check would ask for what other suites stored.
    app.get(SchedulerRegistry).deleteCronJob('analysis');
    return {
      reader: app.get<JobReader | null>(JOB_READER, { strict: false }),
      current: await app
        .get(GetCandidateProfileUseCase, { strict: false })
        .execute(),
    };
  }

  async function copyExamples(): Promise<void> {
    for (const name of ['profile', 'cv', 'portfolio']) {
      await copyFile(
        join(examples, `${name}.example.json`),
        join(folder, `${name}.local.json`),
      );
    }
  }

  it('asks Gemini with the settings, and only when somebody asks it', async () => {
    await copyExamples();
    const { reader, current } = await startReader();
    expect(gemini).not.toHaveBeenCalled();
    expect(reader?.model).toBe('some-model');

    const opening = {
      title: 'Desarrollador Java',
      company: 'Empresa Inventada',
      location: 'Cochabamba',
      remote: false,
      description: 'Texto inventado.',
    };
    expect(await reader?.read(opening, current!.profile)).toMatchObject({
      kind: 'temporary',
    });
    expect(gemini).toHaveBeenCalledTimes(1);
    expect(gemini.mock.calls[0]?.[1]?.headers).toMatchObject({
      'x-goog-api-key': 'invented-key',
    });
  });

  it('is off without a key', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    await copyExamples();
    expect((await startReader()).reader).toBeNull();
  });

  it('is off without a profile', async () => {
    expect((await startReader()).reader).toBeNull();
  });

  it('is off, and not the app, when a file of the profile is wrong', async () => {
    await copyExamples();
    await copyFile(
      join(examples, 'cv.example.json'),
      join(folder, 'profile.local.json'),
    );
    const { startTestApp } = await import('./support/start-test-app.js');
    const { JOB_READER } =
      await import('../src/analysis/application/ports/job-reader.port.js');
    app = await startTestApp({ gemini });
    expect(app.get(JOB_READER, { strict: false })).toBeNull();
  });
});
