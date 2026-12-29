import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asStored,
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import type { Opening } from '../../../openings/application/use-cases/register-openings.use-case.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { FRESHTEAM_COMPANIES } from './freshteam-companies.js';
import { FreshteamSource } from './freshteam-source.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const LIST = 'https://tugerente.freshteam.com/jobs';
const MANAGER = `${LIST}/cVvn1v2UqRgT/growth-manager`;
const BACKEND = `${LIST}/ffcsW3PEEiDw/backend-developer-remote`;
const list = readSourceFixture('freshteam/jobs.fixture.html');
const page = readSourceFixture('freshteam/job-page.fixture.html');
const COMPANY = { account: 'tugerente', name: 'tuGerente', country: 'BO' };

describe('FreshteamSource', () => {
  let site: FakeSite;
  let stored: Opening[];
  const logger = { warn: vi.fn() };

  beforeEach(() => {
    site = new FakeSite().answer(LIST, list).answer(BACKEND, page);
    stored = [];
    logger.warn.mockReset();
  });

  const create = () =>
    new FreshteamSource(
      COMPANY,
      {
        storedOpenings: { execute: () => Promise.resolve(stored) },
        logger,
        now: () => NOW,
      },
      { fetch: site.fetch, pause: () => Promise.resolve() },
    );
  const read = () => create().fetchOpenings();

  it('makes each company its own source, with the page of its jobs', () => {
    expect(FRESHTEAM_COMPANIES).toEqual([COMPANY]);
    expect(create()).toMatchObject({
      id: 'freshteam:tugerente',
      name: 'tugerente.freshteam.com',
      url: LIST,
    });
  });

  it('returns every job, with the text of the ones of software', async () => {
    expect(await read()).toStrictEqual([
      {
        sourceId: 'freshteam:tugerente',
        externalId: 'cVvn1v2UqRgT',
        title: 'Growth Manager',
        company: 'tuGerente',
        location: 'Santa Cruz, Bolivia',
        country: 'BO',
        remote: false,
        description: '',
        postedAt: null,
        closesAt: null,
        url: MANAGER,
      },
      {
        sourceId: 'freshteam:tugerente',
        externalId: 'ffcsW3PEEiDw',
        title: 'BACKEND DEVELOPER (Remote)',
        company: 'tuGerente',
        location: 'Santa Cruz, Bolivia',
        country: 'BO',
        remote: true,
        description: [
          'Texto inventado & breve.',
          '',
          '- Primer requisito',
          '- Escribir a [email]',
        ].join('\n'),
        postedAt: new Date('2026-03-05T16:59:34Z'),
        closesAt: null,
        url: BACKEND,
      },
    ]);
    expect(site.visits).toEqual([LIST, BACKEND]);
  });

  it('does not visit again a page that it read', async () => {
    const first = await read();
    stored = asStored(first, NOW);
    site.takeVisits();
    expect(await read()).toEqual(first);
    expect(site.visits).toEqual([LIST]);
  });

  it('takes the country of the place, or the one of the company', async () => {
    const place = 'Santa Cruz, Bolivia (Plurinational State of)';
    site.answer(LIST, list.replaceAll(place, 'Lima, Peru'));
    expect(await read()).toMatchObject([
      { location: 'Lima, Peru', country: 'PE' },
      { location: 'Lima, Peru', country: 'PE', remote: true },
    ]);
    site.answer(LIST, list.replace(place, 'Montero').replace(place, ''));
    expect(await read()).toMatchObject([
      { location: 'Montero', country: 'BO' },
      { location: 'Remote', country: 'BO', remote: true },
    ]);
  });

  it('returns an empty list when the company honestly has no jobs', async () => {
    site.answer(LIST, list.replace(/<ul>[\s\S]*<\/ul>/, ''));
    expect(await read()).toEqual([]);
  });

  it.each<[string, string | number, RegExp]>([
    ['has an error status', 500, /HTTP 500/],
    ['is another page', '<html></html>', /not the list/],
    ['is cut in the middle', list.slice(0, 1500), /not the list/],
    [
      'has another kind of address',
      list.replace('/jobs/cVvn1v2UqRgT/growth-manager', '/hire/other'),
      /unexpected job address/,
    ],
    [
      'has an address of another site',
      list.replace('/jobs/cVvn1v2UqRgT', 'https://example.com/jobs/a'),
      /unexpected job address/,
    ],
    [
      'does not say what is remote',
      list.replace('data-portal-remote-location="true"', ''),
      /remote/,
    ],
    [
      'has a job without its link',
      list.replace(/<a\s/, '<b ').replace('</a>', '</b>'),
      /1 links to jobs and 2 titles/,
    ],
  ])('fails when the list %s', async (_case, answer, reason) => {
    site.answer(LIST, answer);
    const error = await read().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/freshteam:tugerente: the list /);
    expect(String(error)).toMatch(reason);
  });

  it.each([
    ['date', page.replace('16:59:34 UTC', '')],
    ['text', page.replace(/"description": ".*"/, '"description": ""')],
  ])(
    'fails when its only software page has no %s, and says it',
    async (_case, broken) => {
      site.answer(BACKEND, broken);
      await expect(read()).rejects.toThrow(/1 of 1 job pages/);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining(BACKEND),
      );
    },
  );
});
