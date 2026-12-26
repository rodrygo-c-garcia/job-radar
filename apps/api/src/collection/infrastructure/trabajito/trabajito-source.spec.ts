import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeTrabajito,
  jobPage,
  readFixture,
  SITE,
  sitemapOf,
} from '../../../../test/support/fake-trabajito.js';
import type { Opening } from '../../../openings/application/use-cases/register-openings.use-case.js';
import {
  type CollectedOpening,
  ReadStoppedError,
  SourceReadError,
} from '../../application/ports/job-source.port.js';
import type { SiteClientOptions } from '../site-client.js';
import { TrabajitoSource } from './trabajito-source.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const ANALYST = 'santa-cruz/senior-data-analyst-farmacorp-K62Y';
const ENGINEER = 'santa-cruz/ingeniero-de-software-glow-C4WJ';
const PROGRAMMER = 'cochabamba/programador-full-stack-batebol-sa-GXV6';
const TESTER = 'cochabamba/tester-de-software-acme-T3ST';
const CASHIER = 'santa-cruz/cajero-banco-inventado-AB12';

describe('TrabajitoSource', () => {
  let site: FakeTrabajito;
  let stored: Opening[];
  let discarded: unknown[];
  let recordError: Error | null;
  const logger = { warn: vi.fn() };
  let source: TrabajitoSource;

  beforeEach(() => {
    site = new FakeTrabajito();
    stored = [];
    discarded = [];
    recordError = null;
    logger.warn.mockReset();
    source = create();
  });

  function create(options: SiteClientOptions = {}) {
    return new TrabajitoSource(
      {
        storedOpenings: { execute: () => Promise.resolve(stored) },
        discardedTitles: {
          save: (...call) => {
            if (recordError) return Promise.reject(recordError);
            discarded.push(call);
            return Promise.resolve();
          },
        },
        logger,
        now: () => NOW,
      },
      { fetch: site.fetch, pause: () => Promise.resolve(), ...options },
    );
  }

  /** What `openings` would store after a read. */
  function store(openings: CollectedOpening[]) {
    stored = openings.map((opening) => ({
      ...opening,
      topic: 'development',
      acceptedPlace: true,
      firstSeenAt: NOW,
      closedAt: null,
    }));
  }

  const codes = (openings: CollectedOpening[]) =>
    openings.map(({ externalId }) => externalId);

  const failure = (reading = source.fetchOpenings()) =>
    reading.then(
      () => expect.unreachable('It should have failed'),
      (error: unknown) => error,
    );

  it('has an id and a name for people', () => {
    expect(source.id).toBe('trabajito');
    expect(source.name).toBe('trabajito.com.bo');
  });

  it('returns a normalized opening, without the emails of its text', async () => {
    site.sitemap = readFixture('sitemap.fixture.xml');
    site.publish(ANALYST);

    expect(await source.fetchOpenings()).toStrictEqual([
      {
        sourceId: 'trabajito',
        externalId: 'K62Y',
        title: 'Senior Data Analyst',
        company: 'Farmacorp',
        location: 'Santa Cruz',
        country: 'BO',
        remote: false,
        description: [
          'SENIOR DATA ANALYST',
          '',
          'Texto inventado & breve.',
          '',
          '- Primer requisito',
          '- Escribir a [email]',
        ].join('\n'),
        postedAt: new Date('2026-12-17T03:11:56Z'),
        closesAt: new Date('2027-01-17T03:59:59Z'),
        url: `${SITE}/trabajo/${ANALYST}`,
        sourceUpdatedAt: new Date('2026-12-17T15:26:02Z'),
      },
    ]);
  });

  it('reads the sitemap once and the pages one by one, with a pause', async () => {
    site.publish(ANALYST).publish(ENGINEER);
    const events: string[] = [];
    source = create({
      fetch: async (url, init) => {
        events.push('request');
        const response = await site.fetch(url, init);
        events.push('response');
        return response;
      },
      pause: () => {
        events.push('pause');
        return Promise.resolve();
      },
    });
    await source.fetchOpenings();

    expect(site.visits).toEqual(['sitemap', ANALYST, ENGINEER]);
    expect(events).toEqual([
      'request',
      'response',
      'pause',
      'request',
      'response',
      'pause',
      'request',
      'response',
    ]);
    for (const request of site.requests) {
      expect(request.headers.get('User-Agent')).toMatch(/^job-radar\/0\.1 \(/);
    }
  });

  describe('downloads a page', () => {
    it('only when its address may be a software opening here', async () => {
      const remote = 'remoto/desarrollador-java-acme-R3MT';
      site
        .publish(CASHIER)
        .publish('la-paz/desarrollador-full-stack-bpo-center-XUHY')
        .publish(PROGRAMMER)
        .publish(remote);
      await source.fetchOpenings();
      expect(site.visits).toEqual(['sitemap', PROGRAMMER, remote]);
    });

    it('not again while the sitemap says that it did not change', async () => {
      site.publish(ANALYST).publish(ENGINEER);
      const first = await source.fetchOpenings();
      store(first);
      site.takeVisits();

      source = create();
      expect(await source.fetchOpenings()).toMatchObject(first);
      expect(site.visits).toEqual(['sitemap']);
    });

    it('again when its lastmod changed', async () => {
      site.publish(ANALYST).publish(ENGINEER);
      store(await source.fetchOpenings());
      site.takeVisits();

      const lastmod = '2026-12-18T09:00:00-04:00';
      const page = jobPage({ title: 'Lead Data Analyst' });
      site.publish(ANALYST, { lastmod, page });
      const second = await source.fetchOpenings();
      expect(site.visits).toEqual(['sitemap', ANALYST]);
      expect(second.find(({ externalId }) => externalId === 'K62Y')).toEqual(
        expect.objectContaining({
          title: 'Lead Data Analyst',
          sourceUpdatedAt: new Date(lastmod),
        }),
      );
      expect(codes(second).sort()).toEqual(['C4WJ', 'K62Y']);
    });

    it('never when the filter rejects it, and keeps what is stored', async () => {
      site.publish(ANALYST);
      const [opening] = await source.fetchOpenings();
      store([{ ...opening!, externalId: 'AB12' }]);
      site.jobs.clear();
      site.publish(CASHIER, { lastmod: '2026-12-20T09:00:00-04:00' });
      site.takeVisits();

      expect(codes(await source.fetchOpenings())).toEqual(['AB12']);
      expect(site.visits).toEqual(['sitemap']);
      expect(discarded.at(-1)).toEqual(['trabajito', [], NOW]);
    });

    it('never from another site', async () => {
      const job = (address: string) =>
        `<url><loc>${address}</loc><lastmod>2026-12-17T11:26:02-04:00</lastmod></url>`;
      site.publish(ENGINEER);
      site.sitemap = sitemapOf(
        job(`https://example.com/trabajo/${ANALYST}`),
        job(`${SITE}/trabajo/${ENGINEER}?utm_source=x#top`),
      );
      const [opening] = await source.fetchOpenings();
      expect(site.visits).toEqual(['sitemap', ENGINEER]);
      expect(opening?.url).toBe(`${SITE}/trabajo/${ENGINEER}`);
    });

    it('without following it to another address', async () => {
      site.publish(ENGINEER);
      await source.fetchOpenings();
      expect(site.requests.map(({ redirect }) => redirect)).toEqual([
        'manual',
        'manual',
      ]);
    });
  });

  it('forgets an opening that left the sitemap', async () => {
    site.publish(ANALYST).publish(ENGINEER);
    store(await source.fetchOpenings());
    site.jobs.delete(ANALYST);
    expect(codes(await source.fetchOpenings())).toEqual(['C4WJ']);
  });

  it('reads a remote job, which has no place', async () => {
    const page = jobPage({
      jobLocationType: 'TELECOMMUTE',
      jobLocation: undefined,
    });
    site
      .publish('remoto/desarrollador-java-acme-R3MT', { page })
      .publish('la-paz/desarrollador-remoto-acme-R4MT', { page })
      .publish('remoto/desarrollador-php-acme-R5MT');
    expect(await source.fetchOpenings()).toMatchObject([
      { externalId: 'R3MT', remote: true, location: 'remoto', country: 'BO' },
      { externalId: 'R4MT', remote: true, location: 'la paz', country: 'BO' },
      { externalId: 'R5MT', remote: true, location: 'Santa Cruz' },
    ]);
  });

  it('accepts a page without its optional data', async () => {
    const page = jobPage({
      validThrough: undefined,
      hiringOrganization: undefined,
      jobLocation: { address: { addressLocality: 'Cochabamba' } },
    });
    site.publish(PROGRAMMER, { page });
    expect(await source.fetchOpenings()).toMatchObject([
      {
        closesAt: null,
        company: '',
        location: 'Cochabamba',
        country: 'BO',
      },
    ]);
  });

  describe('fails, naming the source, when the sitemap', () => {
    const job = (loc: string, lastmod = '2026-12-17T11:26:02-04:00') =>
      sitemapOf(`<url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`);

    it.each<[string, string | number | Error, RegExp]>([
      ['has an error status', 503, /HTTP 503/],
      ['is somewhere else', 301, /HTTP 301/],
      ['cannot be reached', new Error('no network'), /no network/],
      ['is a web page', '<!doctype html><html></html>', /not a sitemap/],
      ['is an index', '<sitemapindex></sitemapindex>', /not a sitemap/],
      ['has no text', '', /not a sitemap/],
      ['has no jobs', sitemapOf(), /no jobs/],
      [
        'is cut in the middle',
        job(`${SITE}/trabajo/${ENGINEER}`).replace('</urlset>', ''),
        /not a sitemap/,
      ],
      [
        'has a job with another kind of address',
        job(`${SITE}/trabajo/santa-cruz/ingeniero-de-software-glow`),
        /unexpected.*ingeniero-de-software-glow/,
      ],
      [
        'has a job without www',
        job(`https://trabajito.com.bo/trabajo/${ENGINEER}`),
        /unexpected.*C4WJ/,
      ],
      [
        'has a job without https',
        job(`http://www.trabajito.com.bo/trabajo/${ENGINEER}`),
        /unexpected.*C4WJ/,
      ],
      [
        'has a job without a site',
        job(`/trabajo/${ENGINEER}`),
        /unexpected.*C4WJ/,
      ],
      [
        'has a job without a valid lastmod',
        job(`${SITE}/trabajo/${ENGINEER}`, 'ayer'),
        /lastmod.*C4WJ/,
      ],
    ])('%s', async (_case, sitemap, reason) => {
      site.sitemap = sitemap;
      const error = await failure();
      expect(error).toBeInstanceOf(SourceReadError);
      expect(error).toMatchObject({ sourceId: 'trabajito' });
      expect(String(error)).toMatch(/trabajito: the sitemap /);
      expect(String(error)).toMatch(reason);
      expect(site.visits).toEqual(['sitemap']);
      expect(discarded).toEqual([]);
    });
  });

  describe('leaves out', () => {
    it.each([404, 410])('a page that answers %i', async (page) => {
      site.publish(ANALYST, { page }).publish(ENGINEER);
      expect(codes(await source.fetchOpenings())).toEqual(['C4WJ']);
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('a stored opening whose changed page no longer exists', async () => {
      site.publish(ANALYST).publish(ENGINEER);
      store(await source.fetchOpenings());
      site.publish(ANALYST, { lastmod: '2026-12-18T09:00:00Z', page: 404 });
      expect(codes(await source.fetchOpenings())).toEqual(['C4WJ']);
    });

    it.each<[string, string | number]>([
      ['without a posting', '<html></html>'],
      ['that sends to another address', 302],
      [
        'with broken JSON',
        '<script type="application/ld+json">{"@type": "JobPosting",</script>',
      ],
      ['without a title', jobPage({ title: undefined })],
      ['without a posting date', jobPage({ datePosted: undefined })],
      // Without a zone it could be another day.
      ['with a date without zone', jobPage({ datePosted: '2026-12-16' })],
      ['with a wrong closing date', jobPage({ validThrough: 'pronto' })],
    ])('a page %s, and logs its address', async (_case, page) => {
      site.publish(ANALYST, { page }).publish(ENGINEER);
      expect(codes(await source.fetchOpenings())).toEqual(['C4WJ']);
      expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(`${SITE}/trabajo/${ANALYST}`),
      );
    });
  });

  it('keeps a stored opening whose changed page cannot be understood', async () => {
    site.publish(ANALYST).publish(ENGINEER);
    store(await source.fetchOpenings());
    site
      .publish(ANALYST, { lastmod: '2026-12-18T09:00:00Z', page: '<html>' })
      .publish(PROGRAMMER);
    site.takeVisits();

    const openings = await source.fetchOpenings();
    expect(codes(openings).sort()).toEqual(['C4WJ', 'GXV6', 'K62Y']);
    // With its old date, so the next read tries again.
    expect(openings.find(({ externalId }) => externalId === 'K62Y')).toEqual(
      stored.find(({ externalId }) => externalId === 'K62Y'),
    );
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it('fails when more than half of the pages have no posting', async () => {
    site
      .publish(ANALYST, { page: '<html>' })
      .publish(ENGINEER, { page: '<html>' })
      .publish(TESTER, { page: '<html>' })
      .publish(PROGRAMMER);
    const error = await failure();
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/trabajito: 3 of 4 job pages/);

    // When the site is fine again, the next attempt works.
    site.publish(ANALYST).publish(ENGINEER).publish(TESTER);
    expect(await source.fetchOpenings()).toHaveLength(4);
  });

  it.each([403, 500])(
    'leaves out one page that answers %i, and says it',
    async (page) => {
      site.publish(ANALYST, { page }).publish(ENGINEER);
      expect(codes(await source.fetchOpenings())).toEqual(['C4WJ']);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`K62Y.*HTTP ${page}`)),
      );
    },
  );

  it('does not open again a closed job whose page is broken', async () => {
    site.publish(ANALYST);
    store(await source.fetchOpenings());
    stored = stored.map((opening) => ({ ...opening, closedAt: NOW }));
    site.publish(ANALYST, { lastmod: '2026-12-18T09:00:00Z', page: '<html>' });
    expect(await source.fetchOpenings()).toEqual([]);
  });

  it('goes on when the discarded titles cannot be recorded', async () => {
    site.publish(ANALYST).publish(CASHIER);
    recordError = new Error('no table');
    expect(await source.fetchOpenings()).toHaveLength(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('no table'),
    );
  });

  it('keeps no email of the place nor of a discarded address', async () => {
    site
      .publish(ANALYST, {
        page: jobPage({
          jobLocation: {
            address: { addressLocality: 'Santa Cruz (ana@example.com)' },
          },
        }),
      })
      .publish('santa-cruz/cajero-ana@example.com-AB12');
    const [opening] = await source.fetchOpenings();
    expect(opening?.location).toBe('Santa Cruz ([email])');
    expect(JSON.stringify(discarded)).not.toContain('@');
  });

  describe('with only broken pages left to read', () => {
    const BROKEN = ['BD01', 'BD02', 'BD03'].map(
      (code) => `santa-cruz/tester-acme-${code}`,
    );

    beforeEach(async () => {
      site.publish(ANALYST).publish(ENGINEER).publish(PROGRAMMER);
      store(await source.fetchOpenings());
      for (const address of BROKEN) site.publish(address, { page: '<html>' });
      site.takeVisits();
    });

    it('reads a known page again, and goes on when the site is fine', async () => {
      expect(codes(await source.fetchOpenings())).toEqual([
        'K62Y',
        'C4WJ',
        'GXV6',
      ]);
      expect(site.takeVisits()).toEqual(['sitemap', ...BROKEN, ANALYST]);
    });

    it('tries another known page when the first one is gone', async () => {
      site.publish(ANALYST, { page: 404 });
      expect(await source.fetchOpenings()).toHaveLength(3);
      expect(site.takeVisits().slice(-2)).toEqual([ANALYST, ENGINEER]);
    });

    it('fails when the known page cannot be read either', async () => {
      site.publish(ANALYST, { page: '<html>' });
      expect(String(await failure())).toMatch(/3 of 3 job pages/);
    });
  });

  it('does not fail for one or two pages, even if they are the only ones', async () => {
    site
      .publish(ANALYST, { page: '<html>' })
      .publish(ENGINEER, { page: '<html>' });
    expect(await source.fetchOpenings()).toEqual([]);
  });

  describe('fails when a page', () => {
    it.each<[string, number | Error, RegExp]>([
      ['cannot be reached', new Error('no network'), /no network/],
      ['asks to wait', 429, /HTTP 429/],
      ['has a server error', 503, /HTTP 503/],
    ])('%s, and the next attempt goes on from there', async (...args) => {
      const [, page, reason] = args;
      site
        .publish(ANALYST)
        .publish(CASHIER)
        .publish(ENGINEER, { page: '<html>' })
        .publish(PROGRAMMER, { page })
        .publish(TESTER);
      const error = await failure();
      expect(error).toBeInstanceOf(SourceReadError);
      expect(String(error)).toMatch(reason);
      expect(String(error)).toContain(PROGRAMMER);
      expect(site.takeVisits()).toEqual([
        'sitemap',
        ANALYST,
        ENGINEER,
        PROGRAMMER,
      ]);

      site.publish(PROGRAMMER);
      expect(codes(await source.fetchOpenings())).toEqual([
        'K62Y',
        'GXV6',
        'T3ST',
      ]);
      expect(site.visits).toEqual(['sitemap', PROGRAMMER, TESTER]);
      expect(logger.warn).toHaveBeenCalledOnce();
    });

    it('fails, but reads again one that changed since then', async () => {
      site.publish(ANALYST).publish(ENGINEER, { page: 503 });
      await failure();
      site.takeVisits();

      site
        .publish(ANALYST, {
          lastmod: '2026-12-18T09:00:00Z',
          page: jobPage({ title: 'Lead Data Analyst' }),
        })
        .publish(ENGINEER);
      const [first] = await source.fetchOpenings();
      expect(first?.title).toBe('Lead Data Analyst');
      expect(site.visits).toEqual(['sitemap', ANALYST, ENGINEER]);
    });
  });

  it('does not download again what could not be stored', async () => {
    site.publish(ANALYST);
    await source.fetchOpenings();
    site.takeVisits();
    // Nothing was stored since.
    expect(codes(await source.fetchOpenings())).toEqual(['K62Y']);
    expect(site.visits).toEqual(['sitemap']);
  });

  it('records the titles that the filter leaves out in accepted places', async () => {
    site
      .publish(CASHIER)
      .publish(ANALYST)
      .publish('la-paz/cajero-banco-inventado-CD34')
      .publish('remoto/tech-systems-job-remote-micro-1-A2JQ');
    await source.fetchOpenings();
    expect(discarded).toEqual([
      [
        'trabajito',
        [
          `${SITE}/trabajo/${CASHIER}`,
          `${SITE}/trabajo/remoto/tech-systems-job-remote-micro-1-A2JQ`,
        ],
        NOW,
      ],
    ]);
  });

  describe('when the app stops', () => {
    it('ends at once during a pause', async () => {
      site.publish(ANALYST).publish(ENGINEER);
      // The real pause, of some seconds.
      source = create({ pause: undefined });
      const stop = new AbortController();
      const reading = failure(source.fetchOpenings(stop.signal));
      await vi.waitFor(() => expect(site.visits).toEqual(['sitemap']));
      const before = performance.now();
      stop.abort();

      expect(await reading).toBeInstanceOf(ReadStoppedError);
      expect(performance.now() - before).toBeLessThan(500);
      expect(site.visits).toEqual(['sitemap']);
    });

    it('ends at once during a request', async () => {
      site.publish(ANALYST);
      const stop = new AbortController();
      source = create({
        fetch: (_url, init) =>
          new Promise((_resolve, reject) => {
            const signal = init?.signal;
            signal?.addEventListener('abort', () => reject(signal.reason));
            stop.abort();
          }),
      });
      expect(await failure(source.fetchOpenings(stop.signal))).toBeInstanceOf(
        ReadStoppedError,
      );
    });
  });
});
