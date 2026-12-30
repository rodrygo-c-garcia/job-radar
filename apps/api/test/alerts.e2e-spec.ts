import { Logger } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import type { Server } from 'node:http';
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
import type { CollectedOpening } from '../src/collection/application/ports/job-source.port.js';
import { CollectSourceUseCase } from '../src/collection/application/use-cases/collect-source.use-case.js';
import { SwitchSourceUseCase } from '../src/collection/application/use-cases/switch-source.use-case.js';
import { CollectSourcesUseCase } from '../src/collection/application/use-cases/collect-sources.use-case.js';
import {
  NOTIFICATION_HISTORY,
  type NotificationHistory,
} from '../src/notifications/application/ports/notification-history.port.js';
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
    // Of years ago, so its age is the same whenever the tests run.
    postedAt: new Date('2020-03-01T12:00:00Z'),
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
  /** The list of the app, from its next start. */
  let sources: ControlledSource[];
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
    await database.query('DELETE FROM source_setting');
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
    sources = [source];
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
    app = await startTestApp({ sources, telegram });
    await job().stop();
  }

  const job = () => running().get(SchedulerRegistry).getCronJob(ALERTS_JOB);

  const collect = (...openings: CollectedOpening[]) =>
    collectFrom('source:a', openings);

  function collectFrom(id: string, answer: CollectedOpening[] | Error) {
    return running()
      .get(CollectSourceUseCase, { strict: false })
      .execute({
        id,
        fetchOpenings: () =>
          answer instanceof Error
            ? Promise.reject(answer)
            : Promise.resolve(answer),
      });
  }

  /** One check of the schedule, until it ends. */
  const check = () =>
    running().get(ScheduledAlerts, { strict: false }).sendPending();

  /** The days left depend on when the tests run. */
  const messages = () =>
    telegram.mock.calls.map(([, request]) =>
      (JSON.parse(request?.body as string) as { text: string }).text.replace(
        /en \d+ días/,
        'en N días',
      ),
    );

  /** The address that each button of each message opens, by its text. */
  const buttons = () =>
    telegram.mock.calls.map(([, request]) => {
      const { reply_markup: markup } = JSON.parse(request?.body as string) as {
        reply_markup?: { inline_keyboard: { text: string; url: string }[][] };
      };
      return markup?.inline_keyboard.map((row) =>
        row.map(({ text, url }) => `${text}: ${url}`).join(' | '),
      );
    });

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
        '📡 <b>2 vacantes para vos</b>',
        '',
        '💻 <b>DESARROLLO</b>',
        '<blockquote><a href="https://example.com/2">Desarrollador de Software 2</a>',
        'Empresa Inventada · Cochabamba',
        '🗓 Publicada hace más de 1 año',
        '',
        '<a href="https://example.com/1">Desarrollador de Software 1</a>',
        'Empresa Inventada · Cochabamba',
        '🗓 Publicada hace más de 1 año</blockquote>',
        '',
        '<i>Tocá un título para abrir el aviso.</i>',
      ].join('\n'),
    ]);
    expect(buttons()).toEqual([undefined]);
    expect(await saved()).toEqual(['opening 1 accepted', 'opening 2 accepted']);

    await collect(
      ...first,
      collected('3', {
        title: 'ANALISTA BI <SR> & "ETL"',
        closesAt: new Date('2099-04-01T23:59:59-04:00'),
      }),
    );
    await check();
    expect(messages().slice(1)).toEqual([
      [
        '🔎 <b>VACANTE ENCONTRADA</b>',
        '',
        '<b>Analista BI &lt;Sr&gt; &amp; &quot;ETL&quot;</b>',
        '🏢 Empresa Inventada',
        '📍 Cochabamba',
        '📊 Datos e IA',
        '⏳ Cierra <b>el 01/04/2099</b>, en N días',
        '🗓 Publicada <b>hace más de 1 año</b>, el 01/03/2020',
        '',
        '🤖 <i>Sin puntaje todavía</i>',
      ].join('\n'),
    ]);
    expect(buttons().slice(1)).toEqual([
      ['Ver el aviso en example.com: https://example.com/3'],
    ]);

    await check();
    await start();
    await check();
    expect(telegram).toHaveBeenCalledTimes(2);
  });

  describe('a first read that does not fit in a message', () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, index) => collected(`${index + 1}`));
    const idsIn = (texts: string[]) =>
      texts.flatMap((text) =>
        [...text.matchAll(/example\.com\/(\d+)"/g)].map(([, id]) => id),
      );
    const savedAs = async (status: string) =>
      (await saved())
        .filter((row) => row.endsWith(` ${status}`))
        .map((row) => row.split(' ')[1]);

    it('goes in 3 messages, and saves as told only what they had', async () => {
      await collect(...many(200));
      await check();
      expect(messages()).toHaveLength(3);
      const told = idsIn(messages());
      expect(new Set(told).size).toBe(told.length);
      expect((await savedAs('accepted')).toSorted()).toEqual(told.toSorted());
      const leftOut = await savedAs('left-out');
      expect(leftOut).toHaveLength(200 - told.length);
      expect(messages()[2]).toContain(`… y ${leftOut.length} más que no`);

      await start();
      await check();
      expect(telegram).toHaveBeenCalledTimes(3);
    }, 15_000);

    it('goes on after a restart in the middle, without repeating any', async () => {
      await collect(...many(50));
      telegram.mockImplementationOnce(async () => ACCEPTED());
      telegram.mockRejectedValueOnce(new TypeError('fetch failed'));
      await check();
      const first = idsIn(messages().slice(0, 1));
      expect((await savedAs('accepted')).toSorted()).toEqual(first.toSorted());

      await start();
      await check();
      const told = idsIn([
        ...messages().slice(0, 1),
        // Without the one that failed.
        ...messages().slice(2),
      ]);
      expect(told).toHaveLength(50);
      expect(new Set(told).size).toBe(50);
      expect(await savedAs('accepted')).toHaveLength(50);
      expect(messages().every((text) => text.startsWith('📡'))).toBe(true);
    }, 15_000);
  });

  it('says that an opening is new only when it was published lately', async () => {
    const before = collected('1');
    await collect(before);
    await check();
    await collect(
      before,
      collected('2', { postedAt: new Date() }),
      collected('3', { postedAt: null }),
    );
    await check();
    const byId = (id: string) =>
      messages().find((text) => text.includes(`Software ${id}</b>`));
    expect(messages()).toHaveLength(3);
    expect(byId('2')).toMatch(/^🆕 <b>VACANTE NUEVA<\/b>\n/);
    // It is of yesterday if midnight comes during the test.
    expect(byId('2')).toMatch(/\n🆕 Publicada <b>(hoy|ayer)<\/b>\n/);
    expect(byId('3')).toMatch(/^🔎 <b>VACANTE ENCONTRADA<\/b>\n/);
    expect(byId('3')).toContain('\n🗓 No dice cuándo se publicó\n');
  });

  it('puts first in the summary the openings that close soon', async () => {
    await collect(
      collected('1'),
      collected('2', { closesAt: new Date(Date.now() + 2 * 86_400_000) }),
    );
    await check();
    expect(messages()[0]).toMatch(
      /⏰ <b>CIERRAN PRONTO<\/b>\n<blockquote>.*example\.com\/2".*\n.*\n🗓 Publicada .*\n⏳ Cierra el .*<\/blockquote>\n\n💻 <b>DESARROLLO<\/b>\n<blockquote>.*example\.com\/1"/,
    );
  });

  it('stores a QA opening and lists it in the API, without an alert', async () => {
    await collect(collected('1'), collected('2', { title: 'TESTER' }));
    await check();
    await collect(
      collected('1'),
      collected('2', { title: 'TESTER' }),
      collected('3', { title: 'QA AUTOMATION' }),
    );
    await check();
    expect(messages()).toHaveLength(1);
    expect(messages()[0]).toMatch(/^📡 <b>1 vacante para vos/);
    expect(await saved()).toEqual(['opening 1 accepted']);

    const { body } = await request(running().getHttpServer() as Server)
      .get('/openings?topic=qa')
      .expect(200);
    expect(body).toMatchObject({
      total: 2,
      items: [{ title: 'QA AUTOMATION' }, { title: 'TESTER' }],
    });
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
      .get(CollectSourcesUseCase, { strict: false })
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
    const history = running().get<NotificationHistory>(NOTIFICATION_HISTORY, {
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
    expect(await history.findNotifiedOpenings()).toEqual(
      new Map([
        [1, 'accepted'],
        [2, 'accepted'],
      ]),
    );
    expect(await history.findFirstTime()).toEqual(createdAt);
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

  it('does not repeat one when only its publication date changes', async () => {
    await collect(collected('1', { postedAt: null }));
    await check();
    expect(messages()).toHaveLength(1);
    expect(messages()[0]).not.toContain('Publicada');
    await collect(collected('1'));
    await check();
    expect(telegram).toHaveBeenCalledTimes(1);
  });

  it('says the country of a job, and nothing of one that is not for Bolivia', async () => {
    const remote = { country: 'CL', location: '', remote: true };
    await collect(
      collected('1', { ...remote, acceptedFrom: ['latam'] }),
      collected('2', { ...remote, acceptedFrom: ['CL', 'PE'] }),
    );
    await check();
    expect(messages()).toHaveLength(1);
    expect(messages()[0]).toContain('Empresa Inventada · Remoto, LATAM');
    expect(await saved()).toEqual(['opening 1 accepted']);
    // The same job, with something more known of it.
    await collect(collected('1', { ...remote, acceptedFrom: ['world'] }));
    await check();
    expect(telegram).toHaveBeenCalledTimes(1);
  });

  describe('of a job in two sources', () => {
    const NEXOCORP = 'evaluar:nexocorp';
    const TRABAJITO = 'trabajito';
    const VALID = new Date('2099-01-16T23:59:59-04:00');

    // Two real jobs, as each source publishes them.
    const analyst = collected('analyst', {
      title: 'SENIOR DATA ANALYST',
      company: 'NEXOCORP',
      location: 'SANTA CRUZ DE LA SIERRA',
      url: 'https://nexocorp.evaluar.com/trabajo/senior-data-analyst/',
    });
    const analystTwin = collected('K62Y', {
      title: 'Senior Data Analyst',
      company: 'Farmacorp',
      location: 'Santa Cruz',
      closesAt: VALID,
      postedAt: new Date('2020-02-28T12:00:00Z'),
      url: 'https://www.trabajito.com.bo/trabajo/santa-cruz/senior-data-analyst-farmacorp-K62Y',
    });
    const intern = collected('intern', {
      ...analyst,
      externalId: 'intern',
      title: 'PASANTE DE ECOMMERCE - IA',
      url: 'https://nexocorp.evaluar.com/trabajo/pasante/',
    });
    const internTwin = collected('P4S4', {
      ...analystTwin,
      externalId: 'P4S4',
      title: 'Pasante de Ecommerce - IA',
      url: 'https://www.trabajito.com.bo/trabajo/santa-cruz/pasante-de-ecommerce-ia-farmacorp-P4S4',
    });
    // Without an alert. They keep each source with an opening.
    const cashier = collected('cashier', { title: 'CAJERO' });

    const ANALYST_ITEM = [
      '<a href="https://nexocorp.evaluar.com/trabajo/senior-data-analyst/">Senior Data Analyst</a>',
      'NEXOCORP · Santa Cruz de la Sierra',
      '🗓 Publicada hace más de 1 año',
      '⏳ Cierra el 16/01/2099',
      '🔗 También en <a href="https://www.trabajito.com.bo/trabajo/santa-cruz/senior-data-analyst-farmacorp-K62Y">trabajito.com.bo</a>',
    ].join('\n');
    const ANALYST_MESSAGE = [
      '🔎 <b>VACANTE ENCONTRADA</b>',
      '',
      '<b>Senior Data Analyst</b>',
      '🏢 NEXOCORP',
      '📍 Santa Cruz de la Sierra',
      '📊 Datos e IA',
      '⏳ Cierra <b>el 16/01/2099</b>, en N días',
      // The oldest one of the two.
      '🗓 Publicada <b>hace más de 1 año</b>, el 28/02/2020',
      '',
      '🤖 <i>Sin puntaje todavía</i>',
    ].join('\n');
    const ANALYST_BUTTONS = [
      'Ver el aviso en nexocorp.evaluar.com: https://nexocorp.evaluar.com/trabajo/senior-data-analyst/',
      'Ver el aviso en trabajito.com.bo: https://www.trabajito.com.bo/trabajo/santa-cruz/senior-data-analyst-farmacorp-K62Y',
    ];

    /** Both sources are watched and something was notified before. */
    async function watchBoth() {
      const before = collected('before');
      await collectFrom(NEXOCORP, [cashier, before]);
      await collectFrom(TRABAJITO, [cashier]);
      await check();
      telegram.mockClear();
      await database.query('DELETE FROM job_opening WHERE external_id = $1', [
        'before',
      ]);
    }

    const openIds = async () => {
      const rows: { id: string }[] = await database.query(
        `SELECT external_id AS id FROM job_opening
         WHERE closed_at IS NULL AND topic <> 'other' ORDER BY external_id`,
      );
      return rows.map(({ id }) => id);
    };

    it('has one line in the first summary, also after a restart', async () => {
      await collectFrom(NEXOCORP, [analyst, intern]);
      await collectFrom(TRABAJITO, [analystTwin]);
      await check();
      expect(messages()).toHaveLength(1);
      expect(messages()[0]).toMatch(/^📡 <b>2 vacantes para vos/);
      expect(messages()[0]).toContain(ANALYST_ITEM);
      const all = [
        'opening analyst accepted',
        'opening intern accepted',
        'opening K62Y accepted',
      ];
      expect((await saved()).toSorted()).toEqual(all.toSorted());

      await start();
      await check();
      expect(telegram).toHaveBeenCalledTimes(1);
    });

    it('has one message with both buttons when it is found together', async () => {
      await watchBoth();
      await collectFrom(NEXOCORP, [cashier, analyst]);
      await collectFrom(TRABAJITO, [cashier, analystTwin]);
      logged = [];
      await check();
      await check();
      expect(messages()).toEqual([ANALYST_MESSAGE]);
      expect(buttons()).toEqual([ANALYST_BUTTONS]);
      expect(logged).toEqual([
        expect.stringMatching(/^Alert sent: opening \d+\+\d+/),
      ]);
      expect(await saved()).toHaveLength(2);
      expect(await openIds()).toHaveLength(2);
    });

    it('sends nothing for the twin that appears later', async () => {
      await watchBoth();
      await collectFrom(NEXOCORP, [cashier, analyst]);
      await check();
      await start();
      await collectFrom(TRABAJITO, [cashier, analystTwin]);
      logged = [];
      await check();
      await start();
      await check();
      expect(telegram).toHaveBeenCalledTimes(1);
      expect((await saved()).toSorted()).toEqual([
        'opening K62Y repeated',
        'opening analyst accepted',
      ]);
      expect(logged.join('\n')).toMatch(
        /Alert not needed: opening \d+ is the same job as \d+/,
      );
      expect(await openIds()).toHaveLength(2);
    });

    it('is not repeated in the summary of a source that joins later', async () => {
      await collectFrom(NEXOCORP, [analyst, intern]);
      await check();
      const developer = collected('N3W1', { company: 'Batebol S.A.' });
      await collectFrom(TRABAJITO, [analystTwin, internTwin, developer]);
      await check();
      await check();
      expect(messages()).toHaveLength(2);
      expect(messages()[1]).toMatch(/^📡 <b>1 vacante para vos/);
      expect(messages()[1]).toContain('Desarrollador de Software N3W1');
      expect((await saved()).toSorted()).toEqual([
        'opening K62Y repeated',
        'opening N3W1 accepted',
        'opening P4S4 repeated',
        'opening analyst accepted',
        'opening intern accepted',
      ]);
    });

    it('sends nothing at all when the new source only has repeated jobs', async () => {
      await collectFrom(NEXOCORP, [analyst]);
      await check();
      await collectFrom(TRABAJITO, [analystTwin]);
      await check();
      expect(telegram).toHaveBeenCalledTimes(1);
    });

    it('is told again when its twin closed before', async () => {
      await watchBoth();
      await collectFrom(NEXOCORP, [cashier, analyst]);
      await check();
      await collectFrom(NEXOCORP, [cashier]);
      await collectFrom(TRABAJITO, [cashier, analystTwin]);
      await check();
      expect(messages()).toHaveLength(2);
      expect(messages()[1]).toContain('🏢 Farmacorp');
      expect(buttons()[1]).toEqual([ANALYST_BUTTONS[1]]);
      expect((await saved()).toSorted()).toEqual([
        'opening K62Y accepted',
        'opening analyst accepted',
      ]);
    });

    it('is still one message when Telegram fails and the app restarts', async () => {
      await watchBoth();
      await collectFrom(NEXOCORP, [cashier, analyst]);
      telegram.mockRejectedValueOnce(new TypeError('fetch failed'));
      await check();
      expect(await saved()).toEqual([]);

      await start();
      await collectFrom(TRABAJITO, [cashier, analystTwin]);
      await check();
      expect(messages().slice(1)).toEqual([ANALYST_MESSAGE]);
      expect(buttons().slice(1)).toEqual([ANALYST_BUTTONS]);
      expect(await saved()).toHaveLength(2);
    });

    it('is saved whole when the app stops while its message is sent', async () => {
      await watchBoth();
      await collectFrom(NEXOCORP, [cashier, analyst]);
      await collectFrom(TRABAJITO, [cashier, analystTwin]);
      const answer = defer<Response>();
      telegram.mockReturnValueOnce(answer.promise);
      const checking = check();
      await vi.waitFor(() => expect(telegram).toHaveBeenCalled());
      const closing = running().close();
      answer.resolve(ACCEPTED());
      await Promise.all([checking, closing]);
      app = undefined;

      await start();
      await check();
      expect(telegram).toHaveBeenCalledTimes(1);
      expect(await saved()).toHaveLength(2);
    });

    it('is told each time when it is another company, city or level', async () => {
      await watchBoth();
      await collectFrom(NEXOCORP, [cashier, analyst]);
      await collectFrom(TRABAJITO, [
        cashier,
        { ...analystTwin, externalId: 'A', company: 'Batebol S.A.' },
        { ...analystTwin, externalId: 'B', location: 'Cochabamba' },
        { ...analystTwin, externalId: 'C', title: 'Data Analyst' },
      ]);
      await check();
      expect(messages()).toHaveLength(4);
    }, 10_000);
  });

  describe('of sources', () => {
    const HTTP_503 = new Error('source: page 1 answered HTTP 503');
    // Of a topic without alerts, so only the sources have something to say.
    const cashier = collected('cashier', { title: 'CAJERO' });

    beforeEach(async () => {
      sources = ['source:a', 'source:b'].map((id) => new ControlledSource(id));
      await start();
      for (const { id } of sources) await collectFrom(id, [cashier]);
    });

    /** Failed reads at 07:00 in La Paz, whatever the time of the test. */
    async function fail(id: string, times = 3) {
      for (let time = 0; time < times; time++) await collectFrom(id, HTTP_503);
      await database.query(
        `UPDATE source_run SET started_at = '2026-03-10T07:00:00-04:00'
         WHERE source_id = $1 AND status = 'failed'`,
        [id],
      );
    }

    /** Kind, source and status, with the number of the incident left out. */
    async function savedSources() {
      const rows: { row: string }[] = await database.query(
        `SELECT concat_ws(' ', kind, split_part(subject, ' ', 1), status) AS row
         FROM notification ORDER BY id`,
      );
      return rows.map(({ row }) => row);
    }

    const titles = () => messages().map((text) => text.split('\n')[0]);
    const DOWN = '🔌 <b>Una fuente de vacantes tiene problemas</b>';
    const RECOVERED = '✅ <b>Una fuente de vacantes ya no tiene problemas</b>';

    it('warns once about the sources that went down, and once when they recover', async () => {
      await fail('source:a');
      await collectFrom('source:b', []);
      await database.query(
        `UPDATE source_run SET started_at = '2026-03-10T11:05:00-04:00'
         WHERE status = 'empty'`,
      );
      await check();
      expect(messages()).toEqual([
        [
          '🔌 <b>2 fuentes de vacantes tienen problemas</b>',
          '',
          '<blockquote><b>source:a.example.com</b>',
          'Falla al revisarla, desde el 10/03/2026 07:00',
          '',
          '<b>source:b.example.com</b>',
          'De pronto no muestra ninguna vacante, desde el 10/03/2026 11:05</blockquote>',
          '',
          '<i>Mientras tanto pueden faltarte sus vacantes nuevas. Habrá otro aviso cuando se solucione.</i>',
        ].join('\n'),
      ]);
      const warned = [
        'source-down source:a accepted',
        'source-down source:b accepted',
      ];
      expect(await savedSources()).toEqual(warned);

      // The incidents go on, also through a restart.
      await fail('source:a', 1);
      await collectFrom('source:b', []);
      await check();
      await start();
      await check();
      expect(telegram).toHaveBeenCalledTimes(1);

      await collectFrom('source:a', [cashier]);
      await collectFrom('source:b', [cashier]);
      await check();
      await start();
      await check();
      expect(messages().slice(1)).toEqual([
        [
          '✅ <b>2 fuentes de vacantes ya no tienen problemas</b>',
          '',
          '<blockquote><b>source:a.example.com</b>',
          'Volvió a funcionar',
          '',
          '<b>source:b.example.com</b>',
          'Volvió a funcionar</blockquote>',
        ].join('\n'),
      ]);
      expect(await savedSources()).toEqual([
        ...warned,
        'source-recovered source:a accepted',
        'source-recovered source:b accepted',
      ]);
    });

    it('says nothing about a source that fails twice and then works', async () => {
      await fail('source:a', 2);
      await check();
      await collectFrom('source:a', [cashier]);
      await check();
      expect(telegram).not.toHaveBeenCalled();
    });

    it('says nothing about a source that recovered before the warning', async () => {
      await fail('source:a');
      telegram.mockRejectedValueOnce(new TypeError('fetch failed'));
      await check();
      await collectFrom('source:a', [cashier]);
      await check();
      expect(telegram).toHaveBeenCalledTimes(1);
      expect(await savedSources()).toEqual([]);
    });

    it('warns about another source later, and again about a new incident', async () => {
      await fail('source:a');
      await check();
      await collectFrom('source:b', []);
      await check();
      expect(titles()).toEqual([DOWN, DOWN]);
      expect(messages()[1]).toContain('source:b');
      expect(messages()[1]).not.toContain('source:a');

      await collectFrom('source:a', [cashier]);
      await check();
      await collectFrom('source:a', []);
      await check();
      expect(titles().slice(2)).toEqual([RECOVERED, DOWN]);
    });

    it('tells the truth when the zero openings are accepted', async () => {
      for (let time = 0; time < 3; time++) await collectFrom('source:a', []);
      await check();
      const { run } = await collectFrom('source:a', []);
      expect(run).toMatchObject({ status: 'ok', closed: 1 });
      await check();
      expect(messages()[1]).toBe(
        [
          RECOVERED,
          '',
          '<blockquote><b>source:a.example.com</b>',
          'Responde sin ninguna vacante, y ya se toma como cierto. Las que tenía guardadas quedan cerradas</blockquote>',
        ].join('\n'),
      );
    });

    it('says nothing more about a source that was removed while down', async () => {
      await fail('source:a');
      await check();
      await fail('source:b');
      sources = [];
      await start();
      await check();
      expect(telegram).toHaveBeenCalledTimes(1);

      // Back in the list, its incident goes on until it works.
      sources = [new ControlledSource('source:a')];
      await start();
      await check();
      expect(telegram).toHaveBeenCalledTimes(1);
      await collectFrom('source:a', [cashier]);
      await check();
      expect(titles()).toEqual([DOWN, RECOVERED]);
    });

    const turn = (id: string, enabled: boolean) =>
      running()
        .get(SwitchSourceUseCase, { strict: false })
        .execute(id, enabled);

    it('says nothing about a source that is off, nor about that time later', async () => {
      await fail('source:a');
      await turn('source:a', false);
      await check();
      await turn('source:a', true);
      await check();
      expect(telegram).not.toHaveBeenCalled();

      await collectFrom('source:a', []);
      await check();
      expect(titles()).toEqual([DOWN]);
    });

    it('does not take off or on for a recovery, only a good read', async () => {
      await fail('source:a');
      await check();
      await turn('source:a', false);
      await check();
      await turn('source:a', true);
      await check();
      expect(titles()).toEqual([DOWN]);

      await collectFrom('source:a', [cashier]);
      await check();
      expect(titles()).toEqual([DOWN, RECOVERED]);
    });

    it('does not warn about the reads by hand, only that one worked', async () => {
      const byHand = (answer: CollectedOpening[]) =>
        running()
          .get(CollectSourceUseCase, { strict: false })
          .execute(
            { id: 'source:a', fetchOpenings: () => Promise.resolve(answer) },
            { isManual: true },
          );
      for (let time = 0; time < 4; time++) await byHand([]);
      await check();
      expect(telegram).not.toHaveBeenCalled();

      await fail('source:a');
      await check();
      await byHand([cashier]);
      await check();
      expect(titles()).toEqual([DOWN, RECOVERED]);
    });

    it('can save the same warning twice, and keeps the first one', async () => {
      const history = running().get<NotificationHistory>(NOTIFICATION_HISTORY, {
        strict: false,
      });
      const warning = {
        kind: 'source-down' as const,
        sourceId: 'source:a',
        incidentId: 12,
        status: 'accepted' as const,
      };
      const createdAt = new Date('2026-03-10T11:00:00Z');
      await history.saveSources([{ ...warning, createdAt }]);
      await history.saveSources([
        { ...warning, status: 'rejected', createdAt: new Date() },
        { ...warning, kind: 'source-recovered', createdAt },
      ]);
      const found = await history.findSourceNotifications();
      expect(found).toHaveLength(2);
      expect(found).toEqual(
        expect.arrayContaining([
          warning,
          { ...warning, kind: 'source-recovered' },
        ]),
      );
      expect(await history.findNotifiedOpenings()).toEqual(new Map());
      expect(await history.findFirstTime()).toBeNull();
      expect(
        await database.query('SELECT DISTINCT subject FROM notification'),
      ).toEqual([{ subject: 'source:a 12' }]);
    });
  });
});
