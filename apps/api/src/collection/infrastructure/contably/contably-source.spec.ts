import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asStored,
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import type { Opening } from '../../../openings/application/use-cases/register-openings.use-case.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { ContablySource } from './contably-source.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const LIST = 'https://contably.co/careers.html';
const FULL_STACK = 'https://contably.co/jobs/fullstack-bolivia';
const list = readSourceFixture('contably/careers.fixture.html');
const page = readSourceFixture('contably/job-page.fixture.html');

describe('ContablySource', () => {
  let site: FakeSite;
  let stored: Opening[];
  const logger = { warn: vi.fn() };

  beforeEach(() => {
    site = new FakeSite().answer(LIST, list).answer(FULL_STACK, page);
    stored = [];
    logger.warn.mockReset();
  });

  const create = () =>
    new ContablySource(
      {
        storedOpenings: { execute: () => Promise.resolve(stored) },
        logger,
        now: () => NOW,
      },
      { fetch: site.fetch, pause: () => Promise.resolve() },
    );
  const read = () => create().fetchOpenings();

  it('has an id, a name for people and the page of its jobs', () => {
    expect(create()).toMatchObject({
      id: 'contably',
      name: 'contably.co',
      url: LIST,
    });
  });

  it('returns every job, and visits the ones of software for him', async () => {
    const openings = await read();
    expect(site.visits).toEqual([LIST, FULL_STACK]);
    expect(
      openings.map(({ externalId, location, country, remote }) => [
        externalId,
        location,
        country,
        remote,
      ]),
    ).toEqual([
      ['accounting-design-partner-bolivia', 'Any city / Remote', 'BO', true],
      ['fullstack-mexico', 'Mexico / Remote', 'MX', true],
      ['tax-compliance-advisor', 'Bolivia preferred', 'BO', false],
      ['fullstack-bolivia', 'Santa Cruz / Remote', 'BO', true],
    ]);
    expect(openings[3]).toStrictEqual({
      sourceId: 'contably',
      externalId: 'fullstack-bolivia',
      title: 'Full-stack Developer, Bolivia',
      company: 'Contably',
      location: 'Santa Cruz / Remote',
      country: 'BO',
      remote: true,
      description: [
        'About the role',
        '',
        'Invented & short text.',
        '',
        'Stack',
        '',
        'React 18 TypeScript',
        '',
        'Requirements',
        '',
        '- First requirement',
        '- Write to [email]',
      ].join('\n'),
      postedAt: new Date('2026-09-01T04:00:00Z'),
      closesAt: null,
      url: FULL_STACK,
    });
  });

  it('takes from the list a job without a page, also one of software', async () => {
    const jobs = list.replace(
      'Tax / Compliance Advisor</div>',
      'Developer</div>',
    );
    site.answer(LIST, jobs);
    const openings = await read();
    expect(openings).toContainEqual(
      expect.objectContaining({
        externalId: 'developer',
        title: 'Developer',
        description: 'Invented & short text. Write to [email]',
        postedAt: null,
        url: `${LIST}#apply`,
      }),
    );
    expect(site.visits).toEqual([LIST, FULL_STACK]);
  });

  it('does not visit again a page that it read', async () => {
    const first = await read();
    stored = asStored(first, NOW);
    site.takeVisits();
    expect(await read()).toEqual(expect.arrayContaining(first));
    expect(site.visits).toEqual([LIST]);
  });

  it('returns an empty list when the company honestly has no jobs', async () => {
    site.answer(LIST, list.replace(/<a class="role-card"[\s\S]*<\/a>/, ''));
    expect(await read()).toEqual([]);
  });

  it.each<[string, string | number, RegExp]>([
    ['has an error status', 500, /HTTP 500/],
    ['is another page', '<html></html>', /not the list/],
    ['is cut in the middle', list.slice(0, 1500), /not the list/],
    [
      'has another kind of address',
      list.replace('/jobs/fullstack-mexico', 'https://example.com/jobs/a'),
      /unexpected job address/,
    ],
    [
      'has a job without a title',
      list.replace('role-title en', 'other'),
      /without title/,
    ],
    [
      'has a job without a place',
      list
        .replace(/<span class="role-tag en">.*<\/span>/, '')
        .replace(/<span class="role-tag tag-gray en">.*<\/span>/, ''),
      /without place/,
    ],
  ])('fails when the list %s', async (_case, answer, reason) => {
    site.answer(LIST, answer);
    const error = await read().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/contably: the list /);
    expect(String(error)).toMatch(reason);
  });

  it.each([
    ['data', page.replace('JobPosting', 'Thing')],
    ['text', page.replace('job-body', 'other')],
    ['end', page.slice(0, page.indexOf('<div class="apply-box"'))],
  ])('fails when its only software page has no %s', async (_case, broken) => {
    site.answer(FULL_STACK, broken);
    await expect(read()).rejects.toThrow(/contably: 1 of 1 job pages/);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining(FULL_STACK),
    );
  });
});
