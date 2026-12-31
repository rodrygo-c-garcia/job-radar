import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  DISCARDED_TITLE_REPOSITORY,
  type DiscardedTitleRepository,
} from '../src/collection/application/ports/discarded-title-repository.port.js';
import {
  SOURCE_RUN_REPOSITORY,
  type SourceRunRepository,
} from '../src/collection/application/ports/source-run-repository.port.js';
import {
  SOURCE_SETTING_REPOSITORY,
  type SourceSettingRepository,
} from '../src/collection/application/ports/source-setting-repository.port.js';
import { SourceReader } from '../src/collection/application/source-reader.js';
import { CollectSourceUseCase } from '../src/collection/application/use-cases/collect-source.use-case.js';
import { CollectSourcesUseCase } from '../src/collection/application/use-cases/collect-sources.use-case.js';
import { TrabajitoSource } from '../src/collection/infrastructure/trabajito/trabajito-source.js';
import { FindStoredOpeningsUseCase } from '../src/openings/application/use-cases/find-stored-openings.use-case.js';
import { FakeTrabajito, jobPage, SITE } from './support/fake-trabajito.js';
import { startTestApp } from './support/start-test-app.js';

const HOUR_MS = 60 * 60 * 1_000;
const FIRST = new Date('2026-12-26T07:00:00-04:00');
const ANALYST = 'santa-cruz/senior-data-analyst-farmacorp-K62Y';
const ENGINEER = 'santa-cruz/ingeniero-de-software-glow-C4WJ';
const PROGRAMMER = 'cochabamba/programador-full-stack-batebol-sa-GXV6';
const CASHIER = 'santa-cruz/cajero-banco-inventado-AB12';
/** Long after today, because the openings are closed by the real time. */
const OPEN = { validThrough: '2999-01-16T23:59:59-04:00' };

describe('Trabajito with PostgreSQL', () => {
  let app: INestApplication;
  let database: DataSource;
  let collectSource: CollectSourceUseCase;
  let site: FakeTrabajito;
  let source: TrabajitoSource;
  let now: Date;

  beforeAll(async () => {
    app = await startTestApp();
    database = app.get(DataSource);
    collectSource = app.get(CollectSourceUseCase, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await database.query('DELETE FROM source_run');
    await database.query('DELETE FROM job_opening');
    await database.query('DELETE FROM discarded_title');
    now = FIRST;
    site = new FakeTrabajito();
    for (const address of [ANALYST, ENGINEER, PROGRAMMER, CASHIER]) {
      site.publish(address, { page: jobPage(OPEN) });
    }
    source = create();
  });

  /** Another one is like a restart of the app: its memory is empty. */
  function create(pause?: () => Promise<void>) {
    return new TrabajitoSource(
      {
        storedOpenings: app.get(FindStoredOpeningsUseCase, { strict: false }),
        discardedTitles: app.get<DiscardedTitleRepository>(
          DISCARDED_TITLE_REPOSITORY,
          {
            strict: false,
          },
        ),
        logger: { warn: vi.fn() },
        now: () => now,
      },
      { fetch: site.fetch, pause },
    );
  }

  const noPause = () => Promise.resolve();

  async function collect() {
    const { run } = await collectSource.execute(source);
    return run;
  }

  const rows = (): Promise<Record<string, unknown>[]> =>
    database.query('SELECT * FROM job_opening ORDER BY external_id');

  async function openIds() {
    return (await rows())
      .filter((row) => row.closed_at === null)
      .map((row) => row.external_id);
  }

  describe('without pauses', () => {
    beforeEach(() => {
      source = create(noPause);
    });

    it('stores the first read', async () => {
      expect(await collect()).toMatchObject({ status: 'ok', added: 3 });
      expect(site.takeVisits()).toEqual([
        'sitemap',
        ANALYST,
        ENGINEER,
        PROGRAMMER,
      ]);
      expect((await rows())[2]).toMatchObject({
        source_id: 'trabajito',
        external_id: 'K62Y',
        title: 'Senior Data Analyst',
        company: 'Farmacorp',
        topic: 'data',
        // The title says a specialty that is not his.
        accepted_place: false,
        url: `${SITE}/trabajo/${ANALYST}`,
        source_updated_at: new Date('2026-12-17T11:26:02-04:00'),
      });
    });

    it('downloads no page and changes nothing in the second read', async () => {
      await collect();
      const before = await rows();
      site.takeVisits();

      source = create(noPause);
      expect(await collect()).toMatchObject({
        status: 'ok',
        found: 3,
        added: 0,
        updated: 3,
        closed: 0,
      });
      expect(site.visits).toEqual(['sitemap']);
      expect(await rows()).toEqual(before);
    });

    it('refreshes only the opening whose lastmod changed', async () => {
      await collect();
      const [engineer, programmer] = await rows();
      site.takeVisits();
      const lastmod = '2026-12-27T09:00:00-04:00';
      site.publish(ANALYST, {
        lastmod,
        page: jobPage({ ...OPEN, title: 'Lead Data Analyst' }),
      });

      expect(await collect()).toMatchObject({ added: 0, updated: 3 });
      expect(site.visits).toEqual(['sitemap', ANALYST]);
      expect(await rows()).toEqual([
        engineer,
        programmer,
        expect.objectContaining({
          title: 'Lead Data Analyst',
          source_updated_at: new Date(lastmod),
        }),
      ]);
    });

    it('closes what disappears, and opens it again without a visit', async () => {
      await collect();
      site.jobs.delete(ENGINEER);
      const lastmod = '2026-12-27T09:00:00-04:00';
      site.publish(ANALYST, { lastmod, page: 404 });
      expect(await collect()).toMatchObject({ status: 'ok', closed: 2 });
      expect(await openIds()).toEqual(['GXV6']);

      site.takeVisits();
      site.jobs.delete(ANALYST);
      site.publish(ENGINEER);
      expect(await collect()).toMatchObject({ reopened: 1, added: 0 });
      expect(site.visits).toEqual(['sitemap']);
      expect(await openIds()).toEqual(['C4WJ', 'GXV6']);
    });

    it('keeps closed an expired opening that is still listed', async () => {
      const page = jobPage({ validThrough: '2026-01-16T23:59:59-04:00' });
      site.publish(ANALYST, { page });
      await collect();
      const before = await rows();
      expect(await openIds()).toEqual(['C4WJ', 'GXV6']);

      site.takeVisits();
      expect(await collect()).toMatchObject({ closed: 0, reopened: 0 });
      expect(site.visits).toEqual(['sitemap']);
      expect(await rows()).toEqual(before);
    });

    it('changes nothing on a failure, and then goes on from there', async () => {
      site.publish(ENGINEER, { page: 503 });
      const failed = await collect();
      expect(failed.status).toBe('failed');
      expect(failed.error).toMatch(/^trabajito: .*C4WJ answered HTTP 503$/);
      expect(await rows()).toEqual([]);
      expect(site.takeVisits()).toEqual(['sitemap', ANALYST, ENGINEER]);

      site.publish(ENGINEER, { page: jobPage(OPEN) });
      expect(await collect()).toMatchObject({ status: 'ok', added: 3 });
      expect(site.visits).toEqual(['sitemap', ENGINEER, PROGRAMMER]);
    });

    it('records each discarded title once, with its first date', async () => {
      await collect();
      now = new Date(FIRST.getTime() + 4 * HOUR_MS);
      const seller = 'santa-cruz/ejecutivo-de-ventas-acme-CD34';
      site.publish(seller);
      await collect();
      expect(
        await database.query(
          'SELECT * FROM discarded_title ORDER BY first_seen_at',
        ),
      ).toEqual([
        {
          source_id: 'trabajito',
          url: `${SITE}/trabajo/${CASHIER}`,
          first_seen_at: FIRST,
        },
        {
          source_id: 'trabajito',
          url: `${SITE}/trabajo/${seller}`,
          first_seen_at: now,
        },
      ]);
    });
  });

  it('stops with the app without waiting for its pages, and leaves no run', async () => {
    const reporter = {
      collected: vi.fn(),
      historyFailed: vi.fn(),
      stopped: vi.fn(),
      skipped: vi.fn(),
    };
    const collectSources = new CollectSourcesUseCase(
      [source],
      new SourceReader(collectSource, reporter, () => new Date()),
      app.get<SourceRunRepository>(SOURCE_RUN_REPOSITORY, { strict: false }),
      app.get<SourceSettingRepository>(SOURCE_SETTING_REPOSITORY, {
        strict: false,
      }),
      reporter,
      () => new Date(),
    );
    const collecting = collectSources.execute();
    await vi.waitFor(() => expect(site.visits).toEqual(['sitemap']));

    const before = performance.now();
    await collectSources.stop();
    await collecting;
    // The three pages have real pauses of some seconds.
    expect(performance.now() - before).toBeLessThan(1_000);
    expect(reporter.stopped).toHaveBeenCalledExactlyOnceWith('trabajito');
    expect(await database.query('SELECT * FROM source_run')).toEqual([]);
    expect(await rows()).toEqual([]);
  });
});
