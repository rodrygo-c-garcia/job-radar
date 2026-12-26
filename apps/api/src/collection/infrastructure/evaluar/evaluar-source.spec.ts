import { describe, expect, it } from 'vitest';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import type { SiteClientOptions } from '../site-client.js';
import { EVALUAR_COMPANIES } from './evaluar-companies.js';
import { EvaluarSource } from './evaluar-source.js';
import listings from './job-listings.fixture.json' with { type: 'json' };

const [tester, cashier, developer] = listings as [Listing, Listing, Listing];
type Listing = (typeof listings)[number];

interface Totals {
  total?: number;
  pages?: number;
}

function page(items: unknown[], { total, pages = 1 }: Totals = {}): Response {
  return Response.json(items, {
    headers: {
      'X-WP-Total': String(total ?? items.length),
      'X-WP-TotalPages': String(pages),
    },
  });
}

function withMeta(listing: Listing, meta: Partial<Listing['meta']>): Listing {
  return { ...listing, meta: { ...listing.meta, ...meta } };
}

/** A source that receives these responses in order, without real waiting. */
function sourceWith(
  responses: Response[],
  options: SiteClientOptions = {},
): EvaluarSource {
  const pending = [...responses];
  return new EvaluarSource('bancoganadero', {
    fetch: async () => {
      const response = pending.shift();
      if (!response) throw new Error('Unexpected request');
      return response;
    },
    pause: async () => {},
    ...options,
  });
}

describe('EvaluarSource', () => {
  it('makes each company its own source', () => {
    const ids = EVALUAR_COMPANIES.map((name) => new EvaluarSource(name).id);
    expect(ids).toEqual([
      'evaluar:bancoganadero',
      'evaluar:bancoeconomico',
      'evaluar:nexocorp',
      'evaluar:bancounion',
      'evaluar:bnb',
      'evaluar:embol',
      'evaluar:grupokantutani',
      'evaluar:bcpbolivia',
      'evaluar:ypfbrefinacion',
      'evaluar:bagobolivia',
      'evaluar:proesa',
      'evaluar:postulate',
      'evaluar:bancosol',
      'evaluar:bancobisa',
      'evaluar:bancofie',
      'evaluar:tiendas3b',
      'evaluar:sofia',
      'evaluar:unifranz',
    ]);
  });

  it('is named for people as the site of its company', () => {
    expect(new EvaluarSource('bnb').name).toBe('bnb.evaluar.com');
  });

  it('returns normalized openings, without the recruiter contact', async () => {
    const openings = await sourceWith([page([developer])]).fetchOpenings();
    expect(openings).toStrictEqual([
      {
        sourceId: 'evaluar:bancoganadero',
        externalId: '170',
        title: 'DESARROLLADOR DE SOFTWARE',
        company: 'BANCO GANADERO',
        location: 'SANTA CRUZ DE LA SIERRA',
        country: 'BO',
        remote: false,
        description: [
          'Puesto de ejemplo',
          '',
          'Texto inventado & breve.',
          'Segunda línea.',
          '',
          '- Primer requisito',
          '- Segundo requisito',
          '',
          'Cierre.',
        ].join('\n'),
        postedAt: new Date('2026-05-12T19:16:00Z'),
        closesAt: null,
        url: 'https://bancoganadero.evaluar.com/trabajo/desarrollador-de-software/',
      },
    ]);
  });

  it('decodes the HTML entities of titles', async () => {
    const [opening] = await sourceWith([page([cashier])]).fetchOpenings();
    expect(opening?.title).toBe('CAJERO – BASE NIVEL NACIONAL');
  });

  it('removes the emails written in the text', async () => {
    const listing = {
      ...developer,
      title: { rendered: 'DESARROLLADOR rrhh@example.com' },
      content: {
        rendered:
          '<p>Escribe a <a href="mailto:ana.perez+cv@mail.example.com">ana.perez+cv@mail.example.com</a>. Usamos @angular/core.</p>',
      },
    };
    const [opening] = await sourceWith([page([listing])]).fetchOpenings();
    expect(opening?.title).toBe('DESARROLLADOR [email]');
    expect(opening?.description).toBe(
      'Escribe a [email]. Usamos @angular/core.',
    );
  });

  it('reads the remote flag', async () => {
    const remote = withMeta(developer, { _remote_position: 1 });
    const [opening] = await sourceWith([page([remote])]).fetchOpenings();
    expect(opening?.remote).toBe(true);
  });

  it('leaves out filled openings', async () => {
    const filled = withMeta(cashier, { _filled: 1 });
    const openings = await sourceWith([
      page([filled, developer]),
    ]).fetchOpenings();
    expect(openings.map((opening) => opening.externalId)).toEqual(['170']);
  });

  it('reads every page, one request at a time with a pause between them', async () => {
    const events: string[] = [];
    const pages = [[tester], [cashier], [developer]];
    const source = sourceWith([], {
      fetch: async (url) => {
        const number = new URL(new Request(url).url).searchParams.get('page');
        events.push(`request ${number}`);
        await Promise.resolve();
        events.push(`response ${number}`);
        return page(pages[Number(number) - 1] ?? [], { total: 3, pages: 3 });
      },
      pause: async () => {
        events.push('pause');
      },
    });

    const openings = await source.fetchOpenings();

    expect(openings.map((opening) => opening.externalId)).toEqual([
      '313',
      '169',
      '170',
    ]);
    expect(events).toEqual([
      'request 1',
      'response 1',
      'pause',
      'request 2',
      'response 2',
      'pause',
      'request 3',
      'response 3',
    ]);
  });

  it('asks the company site and says who it is', async () => {
    const requests: Request[] = [];
    await sourceWith([], {
      fetch: async (url, init) => {
        requests.push(new Request(url, init));
        return page([]);
      },
    }).fetchOpenings();

    expect(requests.map((request) => request.url)).toEqual([
      'https://bancoganadero.evaluar.com/wp-json/wp/v2/job-listings?per_page=100&page=1',
    ]);
    expect(requests[0]?.headers.get('User-Agent')).toBe(
      'job-radar/0.1 (personal job alerts; +https://github.com/rodrygo-c-garcia/job-radar)',
    );
  });

  it('returns an empty list when the site honestly has no openings', async () => {
    const source = sourceWith([page([], { total: 0, pages: 0 })]);
    await expect(source.fetchOpenings()).resolves.toEqual([]);
  });

  describe('fails, naming the source, instead of returning a short list', () => {
    const { title: _title, ...untitled } = developer;

    it.each<[string, Response[], RegExp]>([
      [
        'a status other than 200',
        [new Response('', { status: 503 })],
        /page 1.*503/,
      ],
      [
        'a later page that fails',
        [
          page([tester], { total: 2, pages: 2 }),
          new Response('', { status: 500 }),
        ],
        /page 2.*500/,
      ],
      ['invalid JSON', [new Response('<html>')], /page 1.*not valid JSON/],
      ['an unexpected shape', [page([untitled])], /page 1.*title/s],
      ['missing totals', [Response.json([developer])], /page 1.*X-WP-Total/],
      [
        'fewer items than the total',
        [page([developer], { total: 2 })],
        /1 of 2/,
      ],
      [
        'a repeated item that hides a missing one',
        [
          page([developer], { total: 2, pages: 2 }),
          page([developer], { total: 2, pages: 2 }),
        ],
        /1 of 2/,
      ],
    ])('on %s', async (_case, responses, reason) => {
      const error = await sourceWith(responses)
        .fetchOpenings()
        .catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(SourceReadError);
      expect(error).toMatchObject({
        sourceId: 'evaluar:bancoganadero',
        message: expect.stringMatching(/^evaluar:bancoganadero: /),
      });
      expect(String(error)).toMatch(reason);
    });

    it('on a timeout', async () => {
      const source = sourceWith([], {
        timeoutMs: 1,
        fetch: (_url, init) =>
          new Promise((_resolve, reject) => {
            const signal = init?.signal;
            signal?.addEventListener('abort', () => reject(signal.reason));
          }),
      });
      await expect(source.fetchOpenings()).rejects.toThrow(
        /^evaluar:bancoganadero: page 1.*timeout/,
      );
    });
  });

  it('keeps the recruiter contact out of the errors', async () => {
    const error = await sourceWith([new Response('recruiter@example.com')])
      .fetchOpenings()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect((error as SourceReadError).cause).toBeUndefined();
    expect(String(error)).not.toContain('recruiter');
  });
});
