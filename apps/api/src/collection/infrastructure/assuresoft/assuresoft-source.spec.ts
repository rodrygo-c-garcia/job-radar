import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asStored,
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import type { Opening } from '../../../openings/application/use-cases/register-openings.use-case.js';
import {
  ReadStoppedError,
  SourceReadError,
} from '../../application/ports/job-source.port.js';
import type { SiteClientOptions } from '../site-client.js';
import { AssureSoftSource } from './assuresoft-source.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const LIST = 'https://www.assuresoft.com/careers/open-positions';
const JOB = `${LIST}/jobs/e_board`;
const SALES = `${JOB}/4738002006`;
const FULL_STACK = `${JOB}/4737031006`;
const BACKEND = `${JOB}/4736833006`;
const list = readSourceFixture('assuresoft/open-positions.fixture.html');
const page = readSourceFixture('assuresoft/job-page.fixture.html');

describe('AssureSoftSource', () => {
  let site: FakeSite;
  let stored: Opening[];
  const logger = { warn: vi.fn() };
  let source: AssureSoftSource;

  beforeEach(() => {
    site = new FakeSite()
      .answer(LIST, list)
      .answer(FULL_STACK, page)
      .answer(BACKEND, page);
    stored = [];
    logger.warn.mockReset();
    source = create();
  });

  const create = (options: SiteClientOptions = {}) =>
    new AssureSoftSource(
      {
        storedOpenings: { execute: () => Promise.resolve(stored) },
        logger,
        now: () => NOW,
      },
      { fetch: site.fetch, pause: () => Promise.resolve(), ...options },
    );
  const failure = (reading = source.fetchOpenings()) =>
    reading.then(
      () => expect.unreachable('It should have failed'),
      (error: unknown) => error,
    );

  it('has an id, a name for people and the page of its jobs', () => {
    expect(source).toMatchObject({
      id: 'assuresoft',
      name: 'assuresoft.com',
      url: LIST,
    });
  });

  it('returns every job, with the text of the ones of software', async () => {
    const [first, second, third] = await source.fetchOpenings();
    expect(first).toStrictEqual({
      sourceId: 'assuresoft',
      externalId: '4738002006',
      title: 'Business Development Representative',
      company: 'AssureSoft',
      location: 'Santa Cruz de la Sierra - Bolivia (On site)',
      country: 'BO',
      remote: false,
      description: '',
      postedAt: NOW,
      closesAt: null,
      url: SALES,
    });
    expect(second).toStrictEqual({
      sourceId: 'assuresoft',
      externalId: '4737031006',
      title: 'Full Stack Developer',
      company: 'AssureSoft',
      location: 'LATAM',
      country: 'BO',
      remote: true,
      description: [
        'Invented & short text.',
        '',
        'Responsibilities',
        '',
        '- First task',
        '- Write to [email]',
      ].join('\n'),
      // The start of that day in Bolivia.
      postedAt: NOW,
      closesAt: null,
      url: FULL_STACK,
    });
    expect(third).toMatchObject({ title: 'Senior / Lead Backend Engineer' });
  });

  it.each([
    ['LATAM', 'BO', true],
    ['Remote (Bolivia)', 'BO', true],
    ['Colombia', 'CO', false],
    ['Remote - Mexico', 'MX', true],
    ['Colombia / Bolivia', 'BO', false],
    ['Santa Cruz, Cochabamba or Bogota, Colombia', 'BO', false],
    ['Cochabamba - Bolivia (Hybrid)', 'BO', false],
    ['La Paz', 'BO', false],
    ['LATAM (On site)', 'BO', false],
  ])('reads the place "%s" as %s, remote: %s', async (place, ...expected) => {
    site.answer(LIST, list.replaceAll('LATAM', place));
    const openings = await source.fetchOpenings();
    const opening = openings.find(({ url }) => url === FULL_STACK);
    expect([opening?.country, opening?.remote]).toEqual(expected);
  });

  it('visits only the software jobs in an accepted place, one by one', async () => {
    const pause = vi.fn(() => Promise.resolve());
    source = create({ pause });
    await source.fetchOpenings();
    expect(site.visits).toEqual([LIST, FULL_STACK, BACKEND]);
    expect(pause).toHaveBeenCalledTimes(2);
    for (const request of site.requests) {
      expect(request.headers.get('User-Agent')).toMatch(/^job-radar\/0\.1 \(/);
      expect(request.redirect).toBe('manual');
    }

    site.takeVisits();
    site.answer(LIST, list.replaceAll('LATAM', 'Remote - Mexico'));
    expect(await create().fetchOpenings()).toHaveLength(3);
    expect(site.visits).toEqual([LIST]);
  });

  it('visits a page again only when its title or place changes', async () => {
    const first = await source.fetchOpenings();
    stored = asStored(first, NOW);
    site.takeVisits();
    source = create();
    expect(await source.fetchOpenings()).toEqual(first);
    expect(site.takeVisits()).toEqual([LIST]);

    site.answer(LIST, list.replace('Full Stack', 'Senior Full Stack'));
    const titles = (await source.fetchOpenings()).map(({ title }) => title);
    expect(titles).toContain('Senior Full Stack Developer');
    expect(site.visits).toEqual([LIST, FULL_STACK]);
  });

  it('keeps the day that it first saw a job without a visit', async () => {
    const before = new Date('2026-12-20T12:00:00Z');
    stored = asStored(await source.fetchOpenings(), before).map((opening) => ({
      ...opening,
      postedAt: before,
    }));
    const [sales] = await create().fetchOpenings();
    expect(sales?.postedAt).toEqual(before);
  });

  it('does not move the date of a job that it visits again', async () => {
    const before = new Date('2026-12-20T12:00:00Z');
    stored = asStored(await source.fetchOpenings(), before).map((opening) => ({
      ...opening,
      postedAt: before,
    }));
    site.answer(LIST, list.replace('Full Stack', 'Senior Full Stack'));
    const openings = await create().fetchOpenings();
    expect(openings.map(({ postedAt }) => postedAt)).toEqual([
      before,
      before,
      before,
    ]);
  });

  describe('when the page of the only new job cannot be read', () => {
    const broken = page.replace('job-content', 'other');

    beforeEach(async () => {
      stored = asStored(await source.fetchOpenings(), NOW).filter(
        ({ url }) => url !== FULL_STACK,
      );
      source = create();
      site.answer(FULL_STACK, broken).takeVisits();
    });

    it('goes on if a page that was read before still can', async () => {
      expect(await source.fetchOpenings()).toHaveLength(2);
      expect(site.visits).toEqual([LIST, FULL_STACK, BACKEND]);
    });

    it('goes on too if the first one that it tries is broken', async () => {
      stored = [
        ...asStored(await create().fetchOpenings(), NOW)
          .filter(({ url }) => url === SALES)
          .map((opening) => ({ ...opening, description: 'Texto inventado.' })),
        ...stored.filter(({ url }) => url !== SALES),
      ];
      site.answer(SALES, 500).takeVisits();
      expect(await create().fetchOpenings()).toHaveLength(2);
      expect(site.visits).toEqual([LIST, FULL_STACK, SALES, BACKEND]);
    });

    it('fails if not, because the site changed', async () => {
      site.answer(BACKEND, broken);
      expect(await failure()).toBeInstanceOf(SourceReadError);
    });
  });

  it('returns an empty list when the site honestly has no jobs', async () => {
    site.answer(LIST, list.replace(/<li class[\s\S]*<\/li>/, ''));
    expect(await source.fetchOpenings()).toEqual([]);
  });

  describe('fails, naming the source, when the list', () => {
    it.each<[string, string | number | Error, RegExp]>([
      ['has an error status', 503, /HTTP 503/],
      ['is somewhere else', 301, /HTTP 301/],
      ['cannot be reached', new Error('no network'), /no network/],
      ['is another page', '<html></html>', /not the list/],
      ['is cut in the middle', list.slice(0, 1800), /not the list/],
      [
        'has a job without its link',
        list.replace('/careers/open-positions/jobs/e_board/4737031006', '#'),
        /2 links to jobs and 3 jobs/,
      ],
      [
        'has another kind of address',
        list.replace('e_board/4737031006', 'e_board/full-stack'),
        /unexpected job address/,
      ],
      [
        'has a job without a title',
        list.replace('<strong>Full Stack Developer</strong>', ''),
        /without title/,
      ],
      ['has a job without a place', list.replace('LATAM', ''), /without place/],
    ])('%s', async (_case, answer, reason) => {
      site.answer(LIST, answer);
      const error = await failure();
      expect(error).toBeInstanceOf(SourceReadError);
      expect(String(error)).toMatch(/assuresoft: the list /);
      expect(String(error)).toMatch(reason);
      expect(site.visits).toEqual([LIST]);
    });
  });

  it('fails when the site is down in a page, and goes on from there', async () => {
    site.answer(BACKEND, 503);
    expect(String(await failure())).toMatch(/assuresoft: .*4736833006.*503/);
    site.answer(BACKEND, page).takeVisits();
    expect(await source.fetchOpenings()).toHaveLength(3);
    expect(site.visits).toEqual([LIST, BACKEND]);
  });

  it.each<[string, string]>([
    ['its data', page.replace('JobPosting', 'Thing')],
    ['its date', page.replace('2026-12-26', 'today')],
    ['its text', page.replace('job-content', 'other')],
    ['its end', page.slice(0, page.indexOf('<form'))],
  ])('leaves out a page without %s, and says it', async (_case, broken) => {
    site.answer(FULL_STACK, broken);
    const openings = await source.fetchOpenings();
    expect(openings.map(({ url }) => url)).toEqual([SALES, BACKEND]);
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(FULL_STACK),
    );
  });

  it('leaves out a page that does not exist, and says it', async () => {
    site.answer(FULL_STACK, 404);
    expect(await source.fetchOpenings()).toHaveLength(2);
    // The list has just said that the job is open.
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      `assuresoft: left out ${FULL_STACK}, it answered HTTP 404`,
    );
  });

  it.each<[string, string | number]>([
    ['do not exist', 404],
    ['are not as expected', '<html></html>'],
  ])('fails the first read when all the pages %s', async (_case, answer) => {
    site.answer(FULL_STACK, answer).answer(BACKEND, answer);
    const error = await failure();
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/assuresoft: 2 of 2 job pages/);
    site.answer(FULL_STACK, page).answer(BACKEND, page);
    expect(await source.fetchOpenings()).toHaveLength(3);
  });

  it('goes on in the first read when one page of three is good', async () => {
    const third = `${JOB}/4738002006`;
    site
      .answer(LIST, list.replace('Business Development Rep', 'Java Developer'))
      .answer(third, 404)
      .answer(FULL_STACK, 404);
    expect(await source.fetchOpenings()).toHaveLength(1);
  });

  it('fails when the pages that it read before no longer exist', async () => {
    stored = asStored(await source.fetchOpenings(), NOW).filter(
      ({ url }) => url !== FULL_STACK,
    );
    site.answer(FULL_STACK, 404).answer(BACKEND, 404);
    source = create();
    expect(String(await failure())).toMatch(/1 of 1 job pages/);
  });

  it('ends at once when the app stops', async () => {
    const stop = new AbortController();
    source = create({ pause: undefined });
    const reading = failure(source.fetchOpenings(stop.signal));
    await vi.waitFor(() => expect(site.visits).toEqual([LIST]));
    stop.abort();
    expect(await reading).toBeInstanceOf(ReadStoppedError);
    expect(site.visits).toEqual([LIST]);
  });
});
