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
import type { JobReading } from '../src/analysis/domain/job-reading.js';
import {
  ANALYSIS_JOB,
  ScheduledAnalysis,
} from '../src/analysis/presentation/scheduled-analysis.js';
import { CollectSourcesUseCase } from '../src/collection/application/use-cases/collect-sources.use-case.js';
import {
  type PublishedOpening,
  RegisterOpeningsUseCase,
} from '../src/openings/application/use-cases/register-openings.use-case.js';
import { ControlledSource } from './support/controlled-source.js';
import { defer } from './support/deferred.js';
import { startTestApp } from './support/start-test-app.js';

// Turned on only for this file, before the imports above load the settings.
// startTestApp refuses to start like this without a false Gemini.
const folder = await vi.hoisted(async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await mkdtemp(`${tmpdir()}/job-radar-analysis-`);
  process.env.PROFILE_DIR = path;
  process.env.GEMINI_API_KEY = 'invented-key';
  process.env.GEMINI_MODEL = 'some-model';
  return path;
});

const EXAMPLES = join(import.meta.dirname, '../../../config');
const NEW_PROFILE = { yearsOfExperience: 4 };

const reading: JobReading = {
  requirements: [
    {
      text: 'Java',
      kind: 'technology',
      importance: 'required',
      isMain: true,
      status: 'met',
      evidence: 'Java en Hoteles Inventados',
    },
  ],
  role: 'backend',
  level: 'unknown',
  yearsRequired: null,
  isPaid: null,
  workplace: {
    mode: 'unknown',
    fromBolivia: 'unknown',
    evidence: '',
  },
  reason: 'Texto que dijo la IA.',
  warnings: [],
  cvHighlights: [],
  bestCase: 'does-not-exist',
};

const READ = () =>
  Response.json({
    status: 'completed',
    steps: [
      {
        type: 'model_output',
        content: [{ type: 'text', text: JSON.stringify(reading) }],
      },
    ],
    usage: {
      total_input_tokens: 5000,
      total_output_tokens: 700,
      total_thought_tokens: 0,
    },
  });

const REFUSE = (status: number, code: string) => () =>
  Response.json({ error: { code, message: 'Invented' } }, { status });

function publish(
  externalId: string,
  changes: Partial<PublishedOpening> = {},
): PublishedOpening {
  return {
    externalId,
    title: `DESARROLLADOR DE SOFTWARE ${externalId}`,
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    country: 'BO',
    remote: false,
    description: 'Texto inventado.',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${externalId}`,
    ...changes,
  };
}

interface Item {
  score: number;
  isProfileOutdated: boolean;
  isContentOutdated: boolean;
}

describe('analysis of the openings with PostgreSQL', () => {
  /** Only to look at the database. */
  let observer: INestApplication;
  let database: DataSource;
  let app: INestApplication<Server> | undefined;
  let source: ControlledSource;
  const gemini = vi.fn<typeof fetch>();
  let logged: string[];

  beforeAll(async () => {
    await writeProfile();
    observer = await startTestApp({ gemini });
    database = observer.get(DataSource);
    // Its own check would ask for the same openings at the start of a minute.
    observer.get(SchedulerRegistry).deleteCronJob(ANALYSIS_JOB);
  });

  afterAll(async () => {
    await observer?.close();
    await rm(folder, { recursive: true });
  });

  beforeEach(async () => {
    await database.query('DELETE FROM analysis_attempt');
    // With the runs of other suites, the source would not be due.
    await database.query('DELETE FROM source_run');
    await database.query('DELETE FROM job_analysis');
    await database.query('DELETE FROM job_opening');
    await writeProfile();
    gemini.mockReset();
    gemini.mockImplementation(async () => READ());
    logged = [];
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation(
        (...texts: unknown[]) => void logged.push(texts.join('\n')),
      );
    }
    source = new ControlledSource('source:a');
    await start();
  });

  afterEach(async () => {
    source.finish();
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
    app = await startTestApp({ sources: [source], gemini });
    await job().stop();
  }

  const job = () => running().get(SchedulerRegistry).getCronJob(ANALYSIS_JOB);

  /** One check of the schedule, until it ends. */
  const check = () =>
    running().get(ScheduledAnalysis, { strict: false }).analyzePending();

  /** Stores the complete list of a source, as a collection does. */
  function collect(sourceId: string, ...openings: PublishedOpening[]) {
    return running()
      .get(RegisterOpeningsUseCase, { strict: false })
      .execute({ sourceId, openings, now: new Date() });
  }

  /** As if this time had passed since every request. */
  const wait = (time: string) =>
    database.query(
      'UPDATE analysis_attempt SET attempted_at = attempted_at - $1::interval',
      [time],
    );

  async function idOf(externalId: string): Promise<number> {
    const rows: { id: number }[] = await database.query(
      'SELECT id FROM job_opening WHERE external_id = $1',
      [externalId],
    );
    return rows[0]!.id;
  }

  /** The requests, as "opening result input output". */
  async function attempts(): Promise<string[]> {
    const rows: { row: string }[] = await database.query(
      `SELECT concat_ws(' ', external_id, result, input_tokens, output_tokens)
              AS row
       FROM analysis_attempt
       JOIN job_opening ON job_opening.id = opening_id
       ORDER BY analysis_attempt.id`,
    );
    return rows.map(({ row }) => row);
  }

  async function analysisOf(externalId: string): Promise<Item | null> {
    const { status, body } = await request(running().getHttpServer()).get(
      `/analyses/${await idOf(externalId)}`,
    );
    return status === 404 ? null : (body as Item);
  }

  const about = (text: RegExp) => logged.filter((line) => text.test(line));

  it('says once at start that it is on, with its model', () => {
    expect(about(/The analysis is/)).toEqual([
      'The analysis is on, with the model some-model',
    ]);
  });

  it('looks for pending openings every minute', async () => {
    const times = job()
      .nextDates(3)
      .map((date) => date.toMillis());
    expect(times.map((time) => time % 60_000)).toEqual([0, 0, 0]);
    expect((times[2] ?? 0) - (times[0] ?? 0)).toBe(120_000);

    await collect('source:a', publish('1'));
    await job().fireOnTick();
    await vi.waitFor(async () => {
      expect(await attempts()).toEqual(['1 read 5000 700']);
    });
  });

  it('reads what fits, newest first, and the API shows it', async () => {
    await collect(
      'source:a',
      publish('old'),
      publish('new', { postedAt: new Date('2026-03-05T12:00:00Z') }),
      publish('far', { location: 'LA PAZ' }),
      publish('other', { title: 'CAJERO' }),
    );
    await check();
    expect(await attempts()).toEqual([
      'new read 5000 700',
      'old read 5000 700',
    ]);
    expect(await analysisOf('new')).toMatchObject({
      score: 100,
      level: 'apply',
      model: 'some-model',
      // The portfolio does not have the case that the AI said.
      bestCase: null,
      isProfileOutdated: false,
      isContentOutdated: false,
    });
    expect(about(/analyzed/)).toEqual([
      `Opening ${await idOf('new')} analyzed: 100 (apply). Tokens: 5000 in, 700 out, 0 thought. Corrected: 1 unknown case`,
      `Opening ${await idOf('old')} analyzed: 100 (apply). Tokens: 5000 in, 700 out, 0 thought. Corrected: 1 unknown case`,
    ]);
    expect(logged.join('\n')).not.toMatch(
      /invented-key|Texto que dijo|Hoteles Inventados|Desarrolladora/,
    );

    await start();
    await check();
    expect(gemini).toHaveBeenCalledTimes(2);
  });

  it('reads twins once, now or when one arrives later', async () => {
    const twin = { title: 'DESARROLLADOR JAVA' };
    await collect('source:a', publish('a', twin));
    await collect('source:b', publish('b', { ...twin, description: 'Otro.' }));
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);

    await collect('source:c', publish('c', twin));
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);
    expect(about(/same job/)).toHaveLength(1);
    for (const id of ['a', 'b', 'c']) {
      expect(await analysisOf(id)).toMatchObject({
        score: 100,
        isContentOutdated: false,
      });
    }

    // One that closes does not take it away from the rest.
    await collect('source:a');
    await collect('source:b');
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);
  });

  it('does not ask again when only the publication date changes', async () => {
    await collect('source:a', publish('1', { postedAt: null }));
    await check();
    await collect('source:a', publish('1'));
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);
    expect(await analysisOf('1')).toMatchObject({
      isContentOutdated: false,
      opening: { postedAt: '2026-03-01T12:00:00.000Z' },
    });
  });

  it('asks only for what Bolivia can do, and not again when that is known', async () => {
    const remote = { country: 'CL', location: '', remote: true };
    await collect(
      'source:a',
      publish('1'),
      publish('2', {
        ...remote,
        title: 'BACKEND DEVELOPER',
        acceptedFrom: ['CL'],
      }),
    );
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);
    await collect('source:a', publish('1', { acceptedFrom: ['BO'] }));
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);
    expect(await analysisOf('1')).toMatchObject({ isContentOutdated: false });
  });

  it('asks again once when the current reading is damaged', async () => {
    await collect('source:a', publish('1'));
    await check();
    await database.query(`UPDATE job_analysis SET reading = '{}'`);
    // The first request was less than a minute ago.
    for (let minute = 0; minute < 3; minute++) await check();
    expect(about(/does not fit/)).toEqual([]);
    await wait('1 minute');
    await check();
    await wait('1 hour');
    await check();
    expect(gemini).toHaveBeenCalledTimes(2);
    expect(await analysisOf('1')).toMatchObject({ score: 100 });
  });

  it('asks again once for the open ones that do not say the place', async () => {
    await collect('source:a', publish('1'), publish('2'), publish('closed'));
    await check();
    expect(gemini).toHaveBeenCalledTimes(3);
    await collect('source:a', publish('1'), publish('2'));
    // As the version before left them.
    await database.query(
      `UPDATE job_analysis SET reading = reading - 'workplace', rules_version = 1`,
    );
    await wait('1 day');
    await start();
    expect(await analysisOf('1')).toMatchObject({
      score: 100,
      workplace: null,
      isProfileOutdated: false,
      isContentOutdated: false,
    });

    gemini.mockImplementation(async () => REFUSE(500, 'api_error')());
    await check();
    expect(gemini).toHaveBeenCalledTimes(4);
    for (const id of ['1', '2']) {
      expect(await analysisOf(id)).toMatchObject({ score: 100 });
    }
    expect(about(/asked again, once/)).toEqual([
      '2 open jobs are asked again, once: their analysis does not say how and from where they can be done. Until then it stays as it was',
    ]);

    gemini.mockImplementation(async () => READ());
    await wait('1 minute');
    await check();
    expect(gemini).toHaveBeenCalledTimes(6);
    for (const id of ['1', '2']) {
      expect(await analysisOf(id)).toMatchObject({
        score: 100,
        workplace: { mode: 'unknown' },
      });
    }
    expect(await analysisOf('closed')).toMatchObject({ workplace: null });

    await wait('4 days');
    await start();
    await check();
    expect(gemini).toHaveBeenCalledTimes(6);
    expect(about(/asked again, once/)).toHaveLength(1);
  });

  it('asks again when the stored reading of a twin is damaged', async () => {
    const twin = { title: 'DESARROLLADOR JAVA' };
    await collect('source:a', publish('a', twin));
    await check();
    await database.query(`UPDATE job_analysis SET reading = '{}'`);
    await collect('source:b', publish('b', twin));
    await check();
    await check();
    expect(gemini).toHaveBeenCalledTimes(2);
    expect(await analysisOf('b')).toMatchObject({ score: 100 });
  });

  it('shows the old analysis as outdated until the new one arrives', async () => {
    await collect('source:a', publish('1'));
    await check();
    await collect('source:a', publish('1', { description: 'Editado.' }));
    gemini.mockImplementation(async () => REFUSE(500, 'api_error')());
    await check();
    expect(await analysisOf('1')).toMatchObject({ isContentOutdated: true });
    gemini.mockImplementation(async () => READ());
    await wait('1 minute');
    await check();
    expect(await analysisOf('1')).toMatchObject({ isContentOutdated: false });

    await writeProfile(NEW_PROFILE);
    // A new profile needs a restart.
    await check();
    expect(gemini).toHaveBeenCalledTimes(3);
    await start();
    expect(await analysisOf('1')).toMatchObject({ isProfileOutdated: true });
    await check();
    expect(await analysisOf('1')).toMatchObject({ isProfileOutdated: false });
    expect(gemini).toHaveBeenCalledTimes(4);

    // It comes back, and its reading is still stored.
    await writeProfile();
    await start();
    await check();
    expect(await analysisOf('1')).toMatchObject({ isProfileOutdated: false });
    expect(gemini).toHaveBeenCalledTimes(4);
    await check();
    expect(about(/a change was undone/)).toHaveLength(1);
  });

  it('waits for Gemini, also after a restart, until it works', async () => {
    await collect('source:a', publish('1'), publish('2'));
    gemini.mockImplementation(async () => REFUSE(500, 'api_error')());
    await check();
    for (const time of ['1 minute', '10 minutes', '1 hour', '1 hour']) {
      const before = gemini.mock.calls.length;
      await start();
      await check();
      expect(gemini).toHaveBeenCalledTimes(before);
      await wait(time);
      await check();
      expect(gemini).toHaveBeenCalledTimes(before + 1);
    }
    gemini.mockImplementation(async () => READ());
    await wait('1 hour');
    await check();
    expect(await attempts()).toEqual([
      '2 temporary',
      '1 temporary',
      '2 temporary',
      '1 temporary',
      '2 temporary',
      '1 read 5000 700',
      '2 read 5000 700',
    ]);
  });

  it('forgets after some days that the answers were wrong', async () => {
    await collect('source:a', publish('1'));
    gemini.mockImplementation(async () => Response.json({ status: 'odd' }));
    await check();
    for (const time of ['1 minute', '10 minutes', '1 hour', '1 hour']) {
      await wait(time);
      await check();
    }
    expect(await attempts()).toEqual(Array(4).fill('1 invalid'));
    expect(await analysisOf('1')).toBeNull();

    gemini.mockImplementation(async () => READ());
    await wait('4 days');
    await check();
    expect(await analysisOf('1')).toMatchObject({ score: 100 });
  });

  it('finds every opening, also when they are more than a page', async () => {
    const ids = Array.from({ length: 120 }, (_, index) => `${index + 1}`);
    await collect('source:a', ...ids.map((id) => publish(id)));
    await check();
    // The limit of a day.
    expect(gemini).toHaveBeenCalledTimes(100);
    await wait('1 day');
    await check();
    expect(await attempts()).toHaveLength(120);
    const rows: unknown[] = await database.query(
      'SELECT DISTINCT opening_id FROM job_analysis',
    );
    expect(rows).toHaveLength(120);
  });

  it('stops everything when the settings are wrong, and says it once', async () => {
    await collect('source:a', publish('1'), publish('2'));
    gemini.mockImplementation(async () => REFUSE(403, 'permission_denied')());
    await check();
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);
    expect(about(/tried again every hour/)).toHaveLength(1);

    // Whoever fixes them restarts the app.
    gemini.mockImplementation(async () => READ());
    await start();
    await check();
    expect(await attempts()).toEqual([
      '2 settings',
      '1 read 5000 700',
      '2 read 5000 700',
    ]);
  });

  it('counts a request whose answer cannot be saved', async () => {
    await collect('source:a', publish('1'));
    await database.query(
      'ALTER TABLE job_analysis ADD CONSTRAINT ck_test CHECK (score < 0)',
    );
    try {
      await check();
    } finally {
      await database.query('ALTER TABLE job_analysis DROP CONSTRAINT ck_test');
    }
    expect(await attempts()).toEqual(['1 unfinished']);
    expect(about(/The analysis stopped until the next check/)).toHaveLength(1);
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);
    await wait('1 minute');
    await check();
    expect(await attempts()).toEqual(['1 unfinished', '1 read 5000 700']);
  });

  it('makes no more than 100 requests in a day', async () => {
    await collect('source:a', publish('1'));
    await database.query(
      `INSERT INTO analysis_attempt (opening_id, profile_version,
                                     content_version, model, result, attempted_at)
       SELECT 0, 'p', 'c', 'some-model', 'invalid', now()
       FROM generate_series(1, 100)`,
    );
    await check();
    await check();
    expect(gemini).not.toHaveBeenCalled();
    expect(about(/its 100 requests of today/)).toHaveLength(1);

    await wait('1 day');
    await check();
    expect(gemini).toHaveBeenCalledTimes(1);
  });

  it('waits for the end of a collection', async () => {
    await collect('source:a', publish('1'));
    const collection = running()
      .get(CollectSourcesUseCase, { strict: false })
      .execute();
    await source.started;
    await check();
    expect(gemini).not.toHaveBeenCalled();
    source.finish();
    await collection;
  });

  it('saves the current reading when the app stops, and skips the rest', async () => {
    await collect('source:a', publish('1'), publish('2'));
    const started = defer<void>();
    const answer = defer<Response>();
    gemini.mockImplementation(() => {
      started.resolve();
      return answer.promise;
    });
    const round = check();
    await started.promise;

    let closed = false;
    const closing = running()
      .close()
      .then(() => {
        closed = true;
      });
    // Time enough for a shutdown that does not wait.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(closed).toBe(false);
    expect(await attempts()).toEqual(['2 unfinished']);

    answer.resolve(READ());
    await closing;
    await round;
    expect(await attempts()).toEqual(['2 read 5000 700']);
  });
});
