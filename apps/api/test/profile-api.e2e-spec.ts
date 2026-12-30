import { createHash } from 'node:crypto';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levelOf } from '../src/analysis/domain/match-score.js';
import { decideAlert } from '../src/notifications/domain/alert-decision.js';

const EXAMPLES = join(import.meta.dirname, '../../../config');

interface Answer {
  version: string | null;
  loadedAt: string | null;
  profile: Record<string, unknown> | null;
  caseUrls: Record<string, string>;
  displayName: string | null;
  analysis: { isOn: boolean; model: string };
  minimumAlertScore: number;
}

describe('GET /profile', () => {
  let folder: string;
  let app: INestApplication<Server> | undefined;
  const gemini = vi.fn<typeof fetch>(async () =>
    Response.json({ error: { code: 'api_error' } }, { status: 500 }),
  );

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'job-radar-profile-api-'));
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

  async function start(): Promise<INestApplication<Server>> {
    const { startTestApp } = await import('./support/start-test-app.js');
    const { SchedulerRegistry } = await import('@nestjs/schedule');
    app = await startTestApp({ gemini });
    // Its own check would ask for what other suites stored.
    app.get(SchedulerRegistry).deleteCronJob('analysis');
    return app;
  }

  async function copyExamples(): Promise<void> {
    for (const name of ['profile', 'cv', 'portfolio']) {
      await copyFile(
        join(EXAMPLES, `${name}.example.json`),
        join(folder, `${name}.local.json`),
      );
    }
  }

  async function get(): Promise<Answer> {
    const { status, body } = await request(app!.getHttpServer()).get(
      '/profile',
    );
    expect(status).toBe(200);
    return body as Answer;
  }

  /** What a request to Gemini says of the candidate. */
  async function sentCandidate(): Promise<string> {
    const { RegisterOpeningsUseCase } =
      await import('../src/openings/application/use-cases/register-openings.use-case.js');
    const { ScheduledAnalysis } =
      await import('../src/analysis/presentation/scheduled-analysis.js');
    const database = app!.get(DataSource);
    await database.query('DELETE FROM analysis_attempt');
    await database.query('DELETE FROM job_analysis');
    await database.query('DELETE FROM job_opening');
    await app!.get(RegisterOpeningsUseCase, { strict: false }).execute({
      sourceId: 'source:a',
      now: new Date(),
      openings: [
        {
          externalId: '1',
          title: 'Desarrollador de software',
          company: 'Empresa Inventada',
          location: 'Cochabamba',
          country: 'BO',
          remote: false,
          description: 'Texto inventado.',
          postedAt: new Date('2026-03-01T12:00:00Z'),
          closesAt: null,
          url: 'https://example.com/1',
        },
      ],
    });
    await app!.get(ScheduledAnalysis, { strict: false }).analyzePending();
    expect(gemini).toHaveBeenCalledTimes(1);
    const { input } = JSON.parse(gemini.mock.calls[0]?.[1]?.body as string) as {
      input: string;
    };
    return /<candidate>\n(.*)\n<\/candidate>/.exec(input)![1]!;
  }

  it('gives exactly what is sent to the AI, with its version', async () => {
    await copyExamples();
    const before = Date.now();
    await start();
    const after = Date.now();
    const answer = await get();

    const sent = await sentCandidate();
    expect(answer.profile).toEqual(JSON.parse(sent));
    expect(answer).toEqual({
      version: createHash('sha256').update(sent).digest('hex'),
      loadedAt: expect.any(String) as string,
      profile: expect.objectContaining({
        target: 'Desarrolladora backend semi senior',
        notConfirmed: ['Kubernetes', 'AWS'],
      }) as object,
      caseUrls: { 'inventario-simple': 'https://inventario.example.com/' },
      displayName: null,
      analysis: { isOn: true, model: 'some-model' },
      minimumAlertScore: 50,
    });
    const loadedAt = new Date(answer.loadedAt!);
    expect(loadedAt.toISOString()).toBe(answer.loadedAt);
    expect(loadedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(loadedAt.getTime()).toBeLessThanOrEqual(after);
  });

  it('gives nothing that must stay in the files or the settings', async () => {
    await copyExamples();
    const file = join(folder, 'profile.local.json');
    const text = await readFile(file, 'utf8');
    await writeFile(
      file,
      JSON.stringify({
        ...(JSON.parse(text) as object),
        note: 'nota privada',
        phone: '70000000',
        neverSend: ['Ana Inventada'],
      }),
    );
    await start();
    // The addresses are apart, for the panel. The next test is about them.
    const { caseUrls: _, ...rest } = await get();
    const answer = JSON.stringify(rest);
    for (const secret of [
      /neverSend/,
      /Ana Inventada/,
      /"note"|nota privada|Invented/,
      /phone|70000000/,
      /url|https?:|example\.com/i,
      /invented-key/,
      /\.json|job-radar-profile-api/,
    ]) {
      expect(answer).not.toMatch(secret);
    }
  });

  it('gives the address of each case apart, and never to the AI', async () => {
    await copyExamples();
    await start();
    const { caseUrls, profile } = await get();
    const address = 'https://inventario.example.com/';
    expect(caseUrls).toEqual({ 'inventario-simple': address });
    // Its id is the one that the panel has in the profile.
    expect(profile?.cases).toEqual([
      expect.objectContaining({ id: 'inventario-simple' }),
    ]);
    const anAddress = /https?:|inventario\.example|"url"|caseUrls/i;
    expect(JSON.stringify(profile)).not.toMatch(anAddress);
    expect(await sentCandidate()).not.toMatch(anAddress);
  });

  it('keeps the loaded one until a restart, as the analysis does', async () => {
    await copyExamples();
    await start();
    const loaded = await get();
    const file = join(folder, 'profile.local.json');
    const text = await readFile(file, 'utf8');
    await writeFile(
      file,
      JSON.stringify({
        ...(JSON.parse(text) as object),
        yearsOfExperience: 9,
      }),
    );
    expect(await get()).toEqual(loaded);
    expect(JSON.parse(await sentCandidate())).toEqual(loaded.profile);

    await app!.close();
    await start();
    const renewed = await get();
    expect(renewed.profile).toMatchObject({ yearsOfExperience: 9 });
    expect(renewed.version).not.toBe(loaded.version);
  });

  it('gives the profile without a key, and says that the analysis is off', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    await copyExamples();
    await start();
    expect(await get()).toMatchObject({
      version: expect.stringMatching(/^[\da-f]{64}$/) as string,
      profile: { yearsOfExperience: 3 },
      analysis: { isOn: false, model: 'some-model' },
    });
  });

  const WITHOUT_PROFILE = {
    version: null,
    loadedAt: null,
    profile: null,
    caseUrls: {},
    displayName: null,
    analysis: { isOn: false, model: 'some-model' },
    minimumAlertScore: 50,
  };

  it('answers without a profile', async () => {
    await start();
    expect(await get()).toEqual(WITHOUT_PROFILE);
  });

  it('answers the same when a file is wrong, without its problem', async () => {
    await copyExamples();
    await writeFile(join(folder, 'cv.local.json'), '{"experience":["x"]}');
    await start();
    expect(await get()).toEqual(WITHOUT_PROFILE);
  });

  it('gives the name for the panel, which the AI never gets', async () => {
    vi.stubEnv('DISPLAY_NAME', ' Ana ');
    await copyExamples();
    await start();
    const { displayName, profile } = await get();
    expect(displayName).toBe('Ana');
    expect(profile).not.toHaveProperty('displayName');
    expect(await sentCandidate()).not.toMatch(/displayName|\bAna\b/);
    expect(gemini.mock.calls[0]?.[1]?.body).not.toMatch(/\bAna\b/);
  });

  it('gives the name also without a profile', async () => {
    vi.stubEnv('DISPLAY_NAME', 'Ana');
    await start();
    expect(await get()).toEqual({ ...WITHOUT_PROFILE, displayName: 'Ana' });
  });

  it('is the lowest score that the alerts send', async () => {
    await start();
    const { minimumAlertScore } = await get();
    const now = new Date();
    const decisionOf = (score: number) =>
      decideAlert(
        [
          {
            firstSeenAt: now,
            unreadSince: null,
            hasRequestsLeft: false,
            match: {
              score,
              level: levelOf(score),
              brakes: [],
              requirements: [],
              jobLevel: 'unknown',
              yearsRequired: null,
              yearsOfExperience: 3,
              reason: '',
              warnings: [],
              workplace: null,
            },
          },
        ],
        now,
      ).kind;
    expect(decisionOf(minimumAlertScore)).toBe('alert');
    expect(decisionOf(minimumAlertScore - 1)).toBe('silent');
  });

  it('cannot be changed', async () => {
    await start();
    const { status } = await request(app!.getHttpServer())
      .put('/profile')
      .set('X-Job-Radar', 'panel')
      .send({});
    expect(status).toBe(404);
  });
});
