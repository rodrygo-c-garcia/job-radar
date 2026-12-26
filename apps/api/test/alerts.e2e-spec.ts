import { Logger } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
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
import { CollectSource } from '../src/collection/application/collect-source.js';
import { CollectSources } from '../src/collection/application/collect-sources.js';
import type { CollectedOpening } from '../src/collection/application/job-source.js';
import { TypeOrmNotificationHistory } from '../src/notifications/infrastructure/typeorm-notification-history.js';
import {
  ALERTS_JOB,
  ScheduledAlerts,
} from '../src/notifications/presentation/scheduled-alerts.js';
import { ControlledSource } from './support/controlled-source.js';
import { defer } from './support/deferred.js';
import { startTestApp } from './support/start-test-app.js';

const TOKEN = '123456:invented-token';

// Turned on only for this file, before the imports above load the settings.
// startTestApp refuses to start like this without a false Telegram.
vi.hoisted(() => {
  process.env.TELEGRAM_BOT_TOKEN = '123456:invented-token';
  process.env.TELEGRAM_CHAT_ID = '-1001';
});

function collected(
  externalId: string,
  changes: Partial<CollectedOpening> = {},
): CollectedOpening {
  return {
    sourceId: 'source:a',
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

const ACCEPTED = () => Response.json({ ok: true, result: {} });

describe('alerts with PostgreSQL', () => {
  /** Only to look at the database. */
  let observer: INestApplication;
  let database: DataSource;
  let app: INestApplication | undefined;
  let source: ControlledSource;
  const telegram = vi.fn<typeof fetch>();
  let logged: string[];

  beforeAll(async () => {
    observer = await startTestApp({ telegram });
    database = observer.get(DataSource);
    // Its own check would send the same alerts at the start of a minute.
    observer.get(SchedulerRegistry).deleteCronJob(ALERTS_JOB);
  });

  afterAll(async () => {
    await observer?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM notification');
    await database.query('DELETE FROM source_run');
    await database.query('DELETE FROM job_opening');
    telegram.mockReset();
    telegram.mockImplementation(async () => ACCEPTED());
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

  function running(): INestApplication {
    if (!app) throw new Error('The app is not running');
    return app;
  }

  /** Again, it is a restart. The checks happen only when the test says it. */
  async function start() {
    await app?.close();
    app = await startTestApp({ sources: [source], telegram });
    await job().stop();
  }

  const job = () => running().get(SchedulerRegistry).getCronJob(ALERTS_JOB);

  function collect(...openings: CollectedOpening[]) {
    return running()
      .get(CollectSource, { strict: false })
      .execute({
        id: 'source:a',
        fetchOpenings: () => Promise.resolve(openings),
      });
  }

  /** One check of the schedule, until it ends. */
  const check = () =>
    running().get(ScheduledAlerts, { strict: false }).sendPending();

  const messages = () =>
    telegram.mock.calls.map(
      ([, request]) =>
        (JSON.parse(request?.body as string) as { text: string }).text,
    );

  async function saved() {
    const rows: { row: string }[] = await database.query(
      `SELECT concat_ws(' ', kind, external_id, status) AS row
       FROM notification JOIN job_opening ON job_opening.id::text = subject
       ORDER BY external_id`,
    );
    return rows.map(({ row }) => row);
  }

  it('looks for pending alerts every minute', async () => {
    const times = job()
      .nextDates(3)
      .map((date) => date.toMillis());
    expect(times.map((time) => time % 60_000)).toEqual([0, 0, 0]);
    expect((times[2] ?? 0) - (times[0] ?? 0)).toBe(120_000);

    await collect(collected('1'));
    await job().fireOnTick();
    await vi.waitFor(async () => {
      expect(await saved()).toEqual(['opening 1 accepted']);
    });
  });

  it('sends one summary first, then one message for each new opening', async () => {
    const other = collected('other', { title: 'CAJERO' });
    const far = collected('far', { location: 'LA PAZ' });
    const first = [collected('1'), collected('2'), other, far];
    await collect(...first);
    await check();
    expect(messages()).toEqual([
      [
        '<b>Hay 2 vacantes abiertas que pueden interesarte</b>',
        '',
        '• <a href="https://example.com/2">DESARROLLADOR DE SOFTWARE 2</a> – Empresa Inventada, COCHABAMBA (publicada 01/03/2026)',
        '• <a href="https://example.com/1">DESARROLLADOR DE SOFTWARE 1</a> – Empresa Inventada, COCHABAMBA (publicada 01/03/2026)',
      ].join('\n'),
    ]);
    expect(await saved()).toEqual(['opening 1 accepted', 'opening 2 accepted']);

    await collect(
      ...first,
      collected('3', {
        title: 'ANALISTA QA <SR> & "TESTER"',
        closesAt: new Date('2099-04-01T23:59:59-04:00'),
      }),
    );
    await check();
    expect(messages().slice(1)).toEqual([
      [
        '<b>ANALISTA QA &lt;SR&gt; &amp; &quot;TESTER&quot;</b>',
        'Empresa: Empresa Inventada',
        'Ciudad: COCHABAMBA',
        'Publicada: 01/03/2026',
        'Cierra: 01/04/2099',
        '',
        '<a href="https://example.com/3">Ver la publicación original</a>',
      ].join('\n'),
    ]);

    await check();
    await start();
    await check();
    expect(telegram).toHaveBeenCalledTimes(2);
  });

  it('does not alert again about an opening that closes and returns', async () => {
    await collect(collected('1'), collected('2'));
    await check();
    await collect(collected('2'));
    await collect(collected('1'), collected('2'));
    await check();
    expect(telegram).toHaveBeenCalledTimes(1);
  });

  it('waits while a collection runs', async () => {
    await collect(collected('1'));
    await database.query(`UPDATE source_run SET started_at = '2026-01-01'`);
    const collecting = running()
      .get(CollectSources, { strict: false })
      .execute();
    await source.started;
    await check();
    expect(telegram).not.toHaveBeenCalled();

    source.fail(new Error('no network'));
    await collecting;
    await check();
    expect(telegram).toHaveBeenCalledTimes(1);
  });

  it('keeps everything pending with a wrong token, logged once', async () => {
    await collect(collected('1'));
    telegram.mockImplementation(async () =>
      Response.json(
        { ok: false, error_code: 401, description: 'Unauthorized' },
        { status: 401 },
      ),
    );
    logged = [];
    for (let round = 0; round < 3; round++) await check();
    expect(telegram).toHaveBeenCalledTimes(3);
    expect(await saved()).toEqual([]);
    expect(logged).toEqual([
      expect.stringMatching(/HTTP 401: Unauthorized. Check TELEGRAM_BOT_TOKEN/),
    ]);

    telegram.mockImplementation(async () => ACCEPTED());
    await check();
    expect(await saved()).toEqual(['opening 1 accepted']);
  });

  it('saves a message that Telegram rejects, and does not repeat it', async () => {
    await collect(collected('1'));
    telegram.mockImplementation(async () =>
      Response.json(
        { ok: false, description: "Bad Request: can't parse entities: x" },
        { status: 400 },
      ),
    );
    await check();
    await check();
    expect(telegram).toHaveBeenCalledTimes(1);
    expect(await saved()).toEqual(['opening 1 rejected']);
  });

  it('never writes the token in a log or in the database', async () => {
    await collect(collected('1'));
    const address = `https://api.telegram.org/bot${TOKEN}/sendMessage`;
    telegram.mockRejectedValueOnce(
      new TypeError(`Failed to fetch ${address}`, { cause: address }),
    );
    telegram.mockImplementationOnce(async () =>
      Response.json(
        { description: `can't parse entities: ${address}`, ok: false },
        { status: 400 },
      ),
    );
    await check();
    await check();

    expect(telegram.mock.calls[0]?.[0]).toBe(address);
    expect(await saved()).toEqual(['opening 1 rejected']);
    expect(logged.join('\n')).toContain('Telegram could not be reached');
    expect(logged.join('\n')).toContain('bot***');
    expect(logged.join('\n')).not.toContain('invented-token');
    const rows: unknown = await database.query(
      `SELECT notification::text AS row FROM notification
       UNION ALL SELECT source_run::text FROM source_run`,
    );
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toContain('invented-token');
  });

  it('can save the same notification twice, and keeps the first one', async () => {
    const history = running().get(TypeOrmNotificationHistory, {
      strict: false,
    });
    const createdAt = new Date('2026-03-10T11:00:00Z');
    await history.saveOpenings([
      { openingId: 1, status: 'accepted', createdAt },
    ]);
    await history.saveOpenings([
      { openingId: 1, status: 'rejected', createdAt: new Date() },
      { openingId: 2, status: 'accepted', createdAt },
    ]);
    expect(await history.findNotifiedOpenings()).toEqual(new Set([1, 2]));
    expect(
      await database.query(
        `SELECT kind, subject, status, created_at AS "createdAt"
         FROM notification ORDER BY subject`,
      ),
    ).toEqual([
      { kind: 'opening', subject: '1', status: 'accepted', createdAt },
      { kind: 'opening', subject: '2', status: 'accepted', createdAt },
    ]);
  });

  it('waits on shutdown until the message being sent is saved', async () => {
    await collect(collected('1'));
    const answer = defer<Response>();
    telegram.mockReturnValueOnce(answer.promise);
    const checking = check();
    await vi.waitFor(() => expect(telegram).toHaveBeenCalled());

    let closed = false;
    const closing = running()
      .close()
      .then(() => (closed = true));
    // Time enough for a shutdown that does not wait.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(closed).toBe(false);

    answer.resolve(ACCEPTED());
    await Promise.all([checking, closing]);
    app = undefined;
    expect(await saved()).toEqual(['opening 1 accepted']);
  });
});
