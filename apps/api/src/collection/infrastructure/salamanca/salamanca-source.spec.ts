import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asStored,
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import type { Opening } from '../../../openings/application/use-cases/register-openings.use-case.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { SalamancaSource } from './salamanca-source.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const LIST = 'https://salamancasolutions.com/join-our-team/';
const list = readSourceFixture('salamanca/join-our-team.fixture.html');
const CARDS = /<div class="row">[\s\S]*<\/article>\s*<\/div>\s*<\/div>/;

describe('SalamancaSource', () => {
  let site: FakeSite;
  let stored: Opening[];

  beforeEach(() => {
    site = new FakeSite().answer(LIST, list);
    stored = [];
  });

  const create = () =>
    new SalamancaSource(
      {
        storedOpenings: { execute: () => Promise.resolve(stored) },
        logger: { warn: vi.fn() },
        now: () => NOW,
      },
      { fetch: site.fetch, pause: () => Promise.resolve() },
    );
  const read = () => create().fetchOpenings();

  it('has an id, a name for people and the page of its jobs', () => {
    expect(create()).toMatchObject({
      id: 'salamanca',
      name: 'salamancasolutions.com',
      url: LIST,
    });
  });

  it('returns every job with its text, with one request', async () => {
    const openings = await read();
    expect(openings).toHaveLength(2);
    expect(openings[0]).toStrictEqual({
      sourceId: 'salamanca',
      externalId: 'market-insights-specialist',
      title: 'Market Insights Specialist',
      company: 'Salamanca Solutions',
      location: 'Santa Cruz',
      country: 'BO',
      remote: false,
      description: [
        'Business Intelligence · On-site · Santa Cruz',
        '',
        'Invented & short text.',
        '',
        'What you need',
        '',
        '- First requirement',
        '- Write to [email]',
      ].join('\n'),
      postedAt: NOW,
      closesAt: null,
      url: `${LIST}?position=market-insights-specialist#joinus-form`,
    });
    expect(openings[1]).toMatchObject({ location: 'Cochabamba' });
    expect(site.visits).toEqual([LIST]);
  });

  it('visits no page for a software job, and sees its new text', async () => {
    const jobs = list.replaceAll('UX Designer', 'Backend Developer');
    site.answer(LIST, jobs);
    const before = new Date('2026-12-20T12:00:00Z');
    stored = asStored(await read(), before).map((opening) => ({
      ...opening,
      postedAt: before,
    }));
    site.takeVisits();
    site.answer(LIST, jobs.replace('Another invented', 'A changed'));
    const [, developer] = await read();
    expect(developer?.description).toContain('A changed text.');
    // The day that it was first seen.
    expect(developer?.postedAt).toEqual(before);
    expect(site.visits).toEqual([LIST]);
  });

  it.each([
    ['Remote', true],
    ['Hybrid', false],
  ])('reads the mode "%s"', async (mode, remote) => {
    site.answer(LIST, list.replaceAll('On-site', mode));
    expect((await read())[0]).toMatchObject({ location: 'Santa Cruz', remote });
  });

  it('reads a remote job without a city', async () => {
    const badge = '<span class="jp-badge body-4">Santa Cruz</span>';
    site.answer(LIST, list.replace('On-site', 'Remote').replace(badge, ''));
    expect((await read())[0]).toMatchObject({
      location: 'Remote',
      remote: true,
    });
  });

  it.each([
    ['0 open positions', list.replace('2 open', '0 open')],
    [
      'no count',
      list.replace(/<span class="open-positions__count[^]*?<\/span>/, ''),
    ],
  ])('returns an empty list with %s and no jobs', async (_case, answer) => {
    site.answer(LIST, answer.replace(CARDS, ''));
    expect(await read()).toEqual([]);
  });

  it.each<[string, string | number, RegExp]>([
    ['has an error status', 503, /HTTP 503/],
    ['is another page', '<html></html>', /not the list/],
    ['is cut in the middle', list.slice(0, 1500), /not the list/],
    ['misses a job', list.replace('2 open', '3 open'), /2 of 3 jobs/],
    ['lost its jobs', list.replace(CARDS, ''), /0 of 2 jobs/],
    [
      'does not say how many it has',
      list.replace('2 open positions', 'Positions'),
      /how many/,
    ],
    [
      'has another kind of address',
      list.replace(
        'https://salamancasolutions.com/join',
        'https://example.com/join',
      ),
      /unexpected job address/,
    ],
    [
      'has a job without its name in the address',
      list.replace('data-slug="ux-designer"', ''),
      /without address/,
    ],
  ])('fails when the page %s', async (_case, answer, reason) => {
    site.answer(LIST, answer);
    const error = await read().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/salamanca: the list /);
    expect(String(error)).toMatch(reason);
  });
});
