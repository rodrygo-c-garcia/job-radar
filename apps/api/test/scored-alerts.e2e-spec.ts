import type { Server } from 'node:http';
import { copyFile, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Logger, type INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type {
  JobReading,
  JobRequirement,
} from '../src/analysis/domain/job-reading.js';
import {
  ANALYSIS_JOB,
  ScheduledAnalysis,
} from '../src/analysis/presentation/scheduled-analysis.js';
import type { CollectedOpening } from '../src/collection/application/ports/job-source.port.js';
import { CollectSourceUseCase } from '../src/collection/application/use-cases/collect-source.use-case.js';
import {
  ALERTS_JOB,
  ScheduledAlerts,
} from '../src/notifications/presentation/scheduled-alerts.js';
import { startTestApp } from './support/start-test-app.js';

// Turned on only for this file, before the imports above load the settings.
// startTestApp refuses to start like this without a false Gemini and Telegram.
const folder = await vi.hoisted(async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await mkdtemp(`${tmpdir()}/job-radar-scored-alerts-`);
  process.env.PROFILE_DIR = path;
  process.env.GEMINI_API_KEY = 'invented-key';
  process.env.TELEGRAM_BOT_TOKEN = '123456:invented-token';
  process.env.TELEGRAM_CHAT_ID = '-1001';
  return path;
});

const EXAMPLES = join(import.meta.dirname, '../../../config');

const java: JobRequirement = {
  text: 'Java',
  kind: 'technology',
  importance: 'required',
  isMain: true,
  status: 'met',
  evidence: 'Java en Hoteles Inventados',
};

/** The score is 100. */
const APPLY: JobReading = {
  requirements: [java],
  role: 'backend',
  level: 'unknown',
  yearsRequired: null,
  isPaid: null,
  workplace: {
    mode: 'unknown',
    fromBolivia: 'unknown',
    evidence: '',
  },
  reason: 'Usás Java <todos> los días.',
  warnings: [],
  cvHighlights: [],
  bestCase: null,
};
/** 60, by the brake of the years. */
const TRY: JobReading = {
  ...APPLY,
  requirements: [
    java,
    {
      ...java,
      text: 'Kafka',
      importance: 'desirable',
      isMain: false,
      status: 'missing',
      evidence: '',
    },
  ],
  yearsRequired: 9,
  warnings: ['Pide viajar'],
};
/** 25, without its main technology. */
const LOW: JobReading = {
  ...APPLY,
  requirements: [{ ...java, status: 'missing', evidence: '' }],
};

const answer = (reading: JobReading) =>
  Response.json({
    status: 'completed',
    steps: [
      {
        type: 'model_output',
        content: [{ type: 'text', text: JSON.stringify(reading) }],
      },
    ],
  });

function collected(
  externalId: string,
  changes: Partial<CollectedOpening> = {},
): CollectedOpening {
  return {
    sourceId: 'source:a',
    externalId,
    title: `DESARROLLADOR ${externalId}`,
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    country: 'BO',
    remote: false,
    description: 'Texto inventado.',
    // Of years ago, so its age is the same whenever the tests run.
    postedAt: new Date('2020-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${externalId}`,
    ...changes,
  };
}

const cashier = collected('cashier', { title: 'CAJERO' });

describe('alerts with score with PostgreSQL', () => {
  /** Only to look at the database. */
  let observer: INestApplication;
  let database: DataSource;
  let app: INestApplication<Server> | undefined;
  const telegram = vi.fn<typeof fetch>();
  const gemini = vi.fn<typeof fetch>();
  /** What Gemini says of each opening, by its title. A number is an error. */
  let readings: Record<string, JobReading | number>;

  beforeAll(async () => {
    await writeProfile();
    observer = await startTestApp({ telegram, gemini });
    database = observer.get(DataSource);
    // Its own checks would do the same at the start of a minute.
    const scheduler = observer.get(SchedulerRegistry);
    for (const name of [ANALYSIS_JOB, ALERTS_JOB]) {
      scheduler.deleteCronJob(name);
    }
  });

  afterAll(async () => {
    await observer?.close();
    await rm(folder, { recursive: true });
  });

  beforeEach(async () => {
    for (const table of [
      'notification',
      'analysis_attempt',
      'job_analysis',
      'source_run',
      'job_opening',
    ]) {
      await database.query(`DELETE FROM ${table}`);
    }
    await writeProfile();
    readings = {};
    telegram.mockReset();
    telegram.mockImplementation(async () =>
      Response.json({ ok: true, result: {} }),
    );
    gemini.mockReset();
    gemini.mockImplementation(async (_, init) => {
      const { input } = JSON.parse(init?.body as string) as { input: string };
      const job = /<job>\n(.*)\n<\/job>/.exec(input)?.[1] ?? '';
      const { title } = JSON.parse(job) as { title: string };
      const reading = readings[title] ?? 500;
      return typeof reading === 'number'
        ? Response.json(
            { error: { code: 'api_error', message: 'Invented' } },
            { status: reading },
          )
        : answer(reading);
    });
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockReturnValue();
    }
    await start();
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.restoreAllMocks();
  });

  /** The example, with some fields changed. */
  async function writeProfile(changes: object = {}): Promise<void> {
    for (const name of ['cv', 'portfolio']) {
      await copyFile(
        join(EXAMPLES, `${name}.example.json`),
        join(folder, `${name}.local.json`),
      );
    }
    const text = await readFile(join(EXAMPLES, 'profile.example.json'), 'utf8');
    await writeFile(
      join(folder, 'profile.local.json'),
      JSON.stringify({ ...(JSON.parse(text) as object), ...changes }),
    );
  }

  function running(): INestApplication<Server> {
    if (!app) throw new Error('The app is not running');
    return app;
  }

  /** Again, it is a restart. The checks happen only when the test says it. */
  async function start() {
    await app?.close();
    app = await startTestApp({ sources: [], telegram, gemini });
    const scheduler = app.get(SchedulerRegistry);
    await scheduler.getCronJob(ANALYSIS_JOB).stop();
    await scheduler.getCronJob(ALERTS_JOB).stop();
  }

  const collect = (...openings: CollectedOpening[]) =>
    collectFrom('source:a', openings);

  const collectFrom = (id: string, openings: CollectedOpening[]) =>
    running()
      .get(CollectSourceUseCase, { strict: false })
      .execute({ id, fetchOpenings: () => Promise.resolve(openings) });

  /** Both sources are watched and something was notified before. */
  async function watchBoth() {
    await collectFrom('source:a', [cashier]);
    await collectFrom('source:b', [cashier]);
    await database.query(
      `INSERT INTO notification (kind, subject, status, created_at)
       VALUES ('opening', '0', 'accepted', now())`,
    );
  }

  /** One check of each schedule, until it ends. */
  const analyze = () =>
    running().get(ScheduledAnalysis, { strict: false }).analyzePending();
  const alert = () =>
    running().get(ScheduledAlerts, { strict: false }).sendPending();

  /** As if this time had passed. What the app has in memory does not change. */
  async function wait(time: string) {
    for (const [table, column] of [
      ['job_opening', 'first_seen_at'],
      ['analysis_attempt', 'attempted_at'],
      ['source_run', 'started_at'],
      ['notification', 'created_at'],
    ]) {
      await database.query(
        `UPDATE ${table} SET ${column} = ${column} - $1::interval`,
        [time],
      );
    }
  }

  const messages = () =>
    telegram.mock.calls.map(
      ([, init]) => (JSON.parse(init?.body as string) as { text: string }).text,
    );

  /** The addresses that the buttons of each message open. */
  const buttons = () =>
    telegram.mock.calls.map(([, init]) => {
      const { reply_markup: markup } = JSON.parse(init?.body as string) as {
        reply_markup?: { inline_keyboard: { url: string }[][] };
      };
      return markup?.inline_keyboard.flat().map(({ url }) => url);
    });

  const titles = () =>
    messages().map((text) => /Desarrollador \w+/.exec(text)?.[0]);

  async function saved(): Promise<string[]> {
    const rows: { row: string }[] = await database.query(
      `SELECT concat_ws(' ', external_id, status) AS row
       FROM notification JOIN job_opening ON job_opening.id::text = subject
       ORDER BY external_id`,
    );
    return rows.map(({ row }) => row);
  }

  async function analyses() {
    const { body } = await request(running().getHttpServer())
      .get('/analyses')
      .expect(200);
    return (
      body as { items: { score: number; opening: { title: string } }[] }
    ).items.map(({ score, opening }) => `${opening.title} ${score}`);
  }

  it('analyzes a new opening, and then alerts with its score, once', async () => {
    await watchBoth();
    readings = { 'DESARROLLADOR 1': APPLY };
    await collect(cashier, collected('1'));
    await alert();
    expect(telegram).not.toHaveBeenCalled();

    await analyze();
    await alert();
    expect(messages()).toEqual([
      [
        '🟢 <b>100 · APLICÁ YA</b>',
        '',
        '<b>Desarrollador 1</b>',
        '🏢 Empresa Inventada',
        '📍 Cochabamba',
        '🗓 Publicada <b>hace más de 1 año</b>, el 01/03/2020',
        '',
        '✅ <b>Cumplís</b>',
        '<blockquote>• Java</blockquote>',
        '',
        '💬 <i>Usás Java &lt;todos&gt; los días.</i>',
      ].join('\n'),
    ]);
    expect(buttons()).toEqual([['https://example.com/1']]);
    expect(await saved()).toEqual(['1 accepted']);

    await start();
    await alert();
    expect(telegram).toHaveBeenCalledTimes(1);
  });

  it('does not alert one that cannot be done from here, and says how the others are', async () => {
    await watchBoth();
    const proven = (
      mode: 'remote' | 'hybrid',
      fromBolivia: 'no' | 'unknown',
      evidence: string,
    ): JobReading => ({
      ...APPLY,
      workplace: { mode, fromBolivia, evidence },
    });
    readings = {
      'DESARROLLADOR 1': proven('remote', 'no', 'must reside in Mexico'),
      'DESARROLLADOR 2': proven('hybrid', 'unknown', '3 días en la oficina'),
      'DESARROLLADOR 3': proven('hybrid', 'unknown', '3 días en la oficina'),
      // The posting does not say it, so it is no reason.
      'DESARROLLADOR 4': proven('remote', 'no', 'only in Colombia'),
    };
    const abroad = { location: 'LATAM', remote: true };
    const office = { description: 'Son 3 días en la oficina.' };
    await collect(
      cashier,
      collected('1', { ...abroad, description: 'You must reside in Mexico.' }),
      collected('2', { ...office, location: 'LA PAZ', remote: true }),
      collected('3', office),
      collected('4', abroad),
    );
    await analyze();
    await alert();
    expect(titles().toSorted()).toEqual(['Desarrollador 3', 'Desarrollador 4']);
    expect(messages().join('\n')).toContain('📍 Cochabamba, Híbrido\n');
    expect((await analyses()).toSorted()).toEqual([
      'DESARROLLADOR 1 45',
      'DESARROLLADOR 2 45',
      'DESARROLLADOR 3 100',
      'DESARROLLADOR 4 100',
    ]);
  });

  it('does not look at the marks to analyze nor to alert', async () => {
    await watchBoth();
    readings = { 'DESARROLLADOR 1': APPLY };
    await collect(cashier, collected('1'));
    const [row]: { id: number }[] = await database.query(
      `SELECT id FROM job_opening WHERE external_id = '1'`,
    );
    await request(running().getHttpServer())
      .put(`/openings/${row?.id}/mark`)
      .set('X-Job-Radar', 'panel')
      .send({ status: 'discarded', reason: 'Queda lejos' })
      .expect(200);
    await analyze();
    await alert();
    expect(messages()[0]).toMatch(/^🟢 <b>100/);
    expect(await saved()).toEqual(['1 accepted']);
  });

  it('says what is missing and why the score is not higher', async () => {
    await watchBoth();
    readings = { 'DESARROLLADOR 1': TRY };
    await collect(cashier, collected('1'));
    await analyze();
    await alert();
    expect(messages()[0]).toMatch(/^🟡 <b>60 · PODÉS INTENTAR<\/b>\n/);
    expect(messages()[0]).toMatch(
      /\n✅ <b>Cumplís<\/b>\n<blockquote>• Java<\/blockquote>\n\n🧩 <b>Te falta<\/b>\n<blockquote>• Kafka <i>\(deseable\)<\/i><\/blockquote>\n\n✋ Piden 9 años y tenés \d+\n\n👀 <b>Tené en cuenta<\/b>\n<blockquote>• Pide viajar<\/blockquote>\n\n💬 /,
    );
  });

  it('says nothing about a low one, which the API still has, until it rises', async () => {
    await watchBoth();
    readings = { 'DESARROLLADOR 1': LOW };
    await collect(cashier, collected('1'));
    await analyze();
    await wait('2 days');
    await alert();
    expect(telegram).not.toHaveBeenCalled();
    expect(await saved()).toEqual([]);
    expect(await analyses()).toEqual(['DESARROLLADOR 1 25']);

    // With a new profile it waits for its new score, although it is old.
    readings = { 'DESARROLLADOR 1': APPLY };
    await writeProfile({ yearsOfExperience: 7 });
    await start();
    await alert();
    expect(telegram).not.toHaveBeenCalled();
    await analyze();
    await alert();
    expect(messages()[0]).toMatch(/^🟢 <b>100/);
    expect(await saved()).toEqual(['1 accepted']);
  });

  it('waits for the new reading of a low posting that was edited', async () => {
    await watchBoth();
    readings = { 'DESARROLLADOR 1': LOW };
    await collect(cashier, collected('1'));
    await analyze();
    await wait('2 days');
    await collect(cashier, collected('1', { description: 'Editado.' }));
    await alert();
    await analyze();
    await alert();
    expect(gemini).toHaveBeenCalledTimes(2);
    expect(telegram).not.toHaveBeenCalled();
  });

  it('goes out without a score 30 minutes after, when the analysis fails', async () => {
    await watchBoth();
    await collect(cashier, collected('1'));
    await analyze();
    await alert();
    await wait('29 minutes');
    await start();
    await alert();
    expect(telegram).not.toHaveBeenCalled();

    await wait('1 minute');
    await alert();
    expect(messages()).toEqual([
      [
        '🔎 <b>VACANTE ENCONTRADA</b>',
        '',
        '<b>Desarrollador 1</b>',
        '🏢 Empresa Inventada',
        '📍 Cochabamba',
        '💻 Desarrollo',
        '🗓 Publicada <b>hace más de 1 año</b>, el 01/03/2020',
        '',
        '🤖 <i>Sin puntaje todavía</i>',
      ].join('\n'),
    ]);
    expect(buttons()).toEqual([['https://example.com/1']]);

    readings = { 'DESARROLLADOR 1': APPLY };
    await analyze();
    await alert();
    expect(await analyses()).toEqual(['DESARROLLADOR 1 100']);
    expect(telegram).toHaveBeenCalledTimes(1);
  });

  it('sends nothing about one that closes while it waits', async () => {
    await watchBoth();
    await collect(cashier, collected('1'));
    await alert();
    await collect(cashier);
    await wait('1 hour');
    await alert();
    expect(telegram).not.toHaveBeenCalled();
  });

  it('sends one first summary, when every opening has its score', async () => {
    readings = {
      'DESARROLLADOR 1': TRY,
      'DESARROLLADOR 2': LOW,
      'DESARROLLADOR 3': APPLY,
    };
    await collect(collected('1'), collected('2'), collected('3'));
    await wait('2 days');
    await alert();
    expect(telegram).not.toHaveBeenCalled();
    await analyze();
    await alert();
    await alert();
    // His years come from the example profile.
    const texts = messages().map((text) =>
      text.replace(/tenés \d+/, 'tenés N'),
    );
    expect(texts).toEqual([
      [
        '📡 <b>2 vacantes para vos</b>',
        '',
        '🟢 <b>APLICÁ YA</b>',
        '<blockquote><b>100</b> · <a href="https://example.com/3">Desarrollador 3</a>',
        'Empresa Inventada · Cochabamba',
        '🗓 Publicada hace más de 1 año</blockquote>',
        '',
        '🟡 <b>PODÉS INTENTAR</b>',
        '<blockquote><b>60</b> · <a href="https://example.com/1">Desarrollador 1</a>',
        'Empresa Inventada · Cochabamba',
        '🗓 Publicada hace más de 1 año',
        '✋ Piden 9 años y tenés N</blockquote>',
        '',
        '<i>Tocá un título para abrir el aviso.</i>',
      ].join('\n'),
    ]);
    expect(await saved()).toEqual(['1 accepted', '3 accepted']);
  });

  it('keeps the first read of a source until its scores arrive, 48 hours at most', async () => {
    // One with a score, and one that Gemini fails to read.
    readings = { 'DESARROLLADOR 1': APPLY };
    await collect(collected('1'), collected('2'));
    await analyze();
    // After a failure nothing is asked for a minute.
    await wait('1 minute');
    await analyze();
    await alert();
    await wait('47 hours');
    await start();
    await alert();
    expect(telegram).not.toHaveBeenCalled();

    // A new one does not wait for them: it goes out after its 30 minutes.
    await collect(collected('1'), collected('2'), collected('3'));
    await analyze();
    await alert();
    expect(telegram).not.toHaveBeenCalled();
    await wait('30 minutes');
    await alert();
    expect(await saved()).toEqual(['3 accepted']);

    await wait('30 minutes');
    await alert();
    await alert();
    expect(telegram).toHaveBeenCalledTimes(2);
    expect(messages()[1]).toMatch(/^📡 <b>2 vacantes para vos/);
    expect(messages()[1]).toContain('SIN PUNTAJE TODAVÍA');
    expect(await saved()).toEqual(['1 accepted', '2 accepted', '3 accepted']);
  });

  it('does not wait when the analysis is off, and keeps silent the low ones', async () => {
    await watchBoth();
    readings = { 'DESARROLLADOR 1': LOW };
    await collect(cashier, collected('1'));
    await analyze();
    // Without the profile the analysis is off.
    await rm(join(folder, 'profile.local.json'));
    await start();
    await collect(cashier, collected('1'), collected('2'));
    await alert();
    expect(titles()).toEqual(['Desarrollador 2']);
    expect(messages()[0]).toContain('🤖 <i>Sin puntaje todavía</i>');
    expect(gemini).toHaveBeenCalledTimes(1);
  });

  describe('of a job in two sources', () => {
    const twin = { title: 'DESARROLLADOR JAVA' };

    it('has one message with the score and both buttons', async () => {
      await watchBoth();
      readings = { [twin.title]: APPLY };
      await collectFrom('source:a', [cashier, collected('a', twin)]);
      await analyze();
      // Nobody read this one yet, and the analysis of the other is good.
      await collectFrom('source:b', [
        cashier,
        collected('b', { ...twin, sourceId: 'source:b' }),
      ]);
      await alert();
      await analyze();
      await alert();
      expect(messages()).toHaveLength(1);
      expect(messages()[0]).toMatch(/^🟢 <b>100/);
      expect(buttons()).toEqual([
        ['https://example.com/b', 'https://example.com/a'],
      ]);
      expect(await saved()).toEqual(['a accepted', 'b accepted']);
      expect(gemini).toHaveBeenCalledTimes(1);
    });

    it('sends nothing for a twin of an already notified one', async () => {
      await watchBoth();
      readings = { [twin.title]: APPLY };
      await collectFrom('source:a', [cashier, collected('a', twin)]);
      await analyze();
      await alert();
      await collectFrom('source:b', [
        cashier,
        collected('b', { ...twin, sourceId: 'source:b' }),
      ]);
      await alert();
      expect(telegram).toHaveBeenCalledTimes(1);
      expect(await saved()).toEqual(['a accepted', 'b repeated']);
    });
  });
});
