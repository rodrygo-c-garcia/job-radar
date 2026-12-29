import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asStored,
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import type { Opening } from '../../../openings/application/use-cases/register-openings.use-case.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { IndattaSource } from './indatta-source.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const LIST =
  'https://www.indatta.com/encuentra-tu-oportunidad-laboral-en-indatta/';
const DEVELOPER = 'https://www.indatta.com/trabajo/desarrollador-de-software/';
const list = readSourceFixture('indatta/jobs.fixture.html');
const page = readSourceFixture('indatta/job-page.fixture.html');
const expired = readSourceFixture('indatta/expired-page.fixture.html');

describe('IndattaSource', () => {
  let site: FakeSite;
  let stored: Opening[];
  let now: Date;
  const logger = { warn: vi.fn() };

  beforeEach(() => {
    site = new FakeSite().answer(LIST, list).answer(DEVELOPER, page);
    stored = [];
    now = NOW;
    logger.warn.mockReset();
  });

  const create = () =>
    new IndattaSource(
      {
        storedOpenings: { execute: () => Promise.resolve(stored) },
        logger,
        now: () => now,
      },
      { fetch: site.fetch, pause: () => Promise.resolve() },
    );
  const read = () => create().fetchOpenings();

  it('has an id, a name for people and the page of its jobs', () => {
    expect(create()).toMatchObject({
      id: 'indatta',
      name: 'indatta.com',
      url: LIST,
    });
  });

  it('returns the jobs, without the tenders', async () => {
    const openings = await read();
    expect(openings).toStrictEqual([
      {
        sourceId: 'indatta',
        externalId: 'auxiliar-de-proyectos-industriales',
        title: 'Auxiliar de Proyectos Industriales – Plazo Fijo',
        company: 'Indatta',
        location: 'Santa Cruz',
        country: 'BO',
        remote: false,
        description: '',
        postedAt: null,
        closesAt: null,
        url: 'https://www.indatta.com/trabajo/auxiliar-de-proyectos-industriales/',
      },
      {
        sourceId: 'indatta',
        externalId: 'desarrollador-de-software',
        title: 'Desarrollador/a de Software',
        company: 'Indatta',
        location: 'Cochabamba',
        country: 'BO',
        remote: false,
        description: [
          'Texto inventado & breve.',
          '',
          '- Primer requisito',
          '- Escribir a [email]',
        ].join('\n'),
        postedAt: new Date('2026-12-20T04:00:00Z'),
        closesAt: null,
        url: DEVELOPER,
      },
    ]);
    expect(site.visits).toEqual([LIST, DEVELOPER]);
  });

  it('leaves out an expired job, although it is still in the list', async () => {
    site.answer(DEVELOPER, expired);
    expect(await read()).toHaveLength(1);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('sees in the next read that a job expired', async () => {
    const source = create();
    stored = asStored(await source.fetchOpenings(), NOW);
    site.answer(DEVELOPER, expired).takeVisits();
    now = new Date('2026-12-26T16:00:00Z');
    expect(await source.fetchOpenings()).toHaveLength(1);
    expect(site.visits).toEqual([LIST, DEVELOPER]);
  });

  it('leaves out a job whose page no longer exists', async () => {
    site.answer(DEVELOPER, 404);
    expect(await read()).toHaveLength(1);
  });

  it('says no date when the page of a job has none', async () => {
    site.answer(DEVELOPER, page.replace(/<time[^]*<\/time>/, ''));
    expect((await read())[1]?.postedAt).toBeNull();
  });

  it('does not take a date of its text for the one of publication', async () => {
    const own = /<time[^]*?<\/time>/;
    const inText = page.replace(
      'Texto inventado',
      'Empieza el <time datetime="2027-01-15">15 de enero</time>. Texto inventado',
    );
    site.answer(DEVELOPER, inText.replace(own, ''));
    const [, undated] = await read();
    expect(undated?.description).toContain('15 de enero');
    expect(undated?.postedAt).toBeNull();

    site.answer(DEVELOPER, inText);
    expect((await read())[1]?.postedAt).toEqual(
      new Date('2026-12-20T04:00:00Z'),
    );
  });

  it('keeps a job that it cannot name nor place well', async () => {
    const [before = '', after = ''] = list.split(
      '<strong>Desarrollador/a de Software</strong>',
    );
    site.answer(LIST, before + after.replace('Base:', ''));
    expect((await read())[1]).toMatchObject({
      title: 'desarrollador de software',
      location: 'Santa Cruz',
    });
  });

  it('tells apart two jobs of one section', async () => {
    const start = list.indexOf('Auxiliar de Proyectos');
    const joined =
      list.slice(0, start) +
      list
        .slice(start)
        .replace(
          /<\/section>\s*<section class="[^"]*elementor-top-section">/,
          '',
        );
    site.answer(LIST, joined);
    expect(joined).not.toBe(list);
    expect(
      (await read()).map(({ title, location }) => [title, location]),
    ).toEqual([
      ['Auxiliar de Proyectos Industriales – Plazo Fijo', 'Santa Cruz'],
      ['Desarrollador/a de Software', 'Cochabamba'],
    ]);
  });

  it('returns an empty list when the page honestly has no jobs', async () => {
    const start = list.slice(0, list.indexOf('<section'));
    const end = list.slice(
      list.lastIndexOf('</section>') + '</section>'.length,
    );
    site.answer(LIST, start + end);
    expect(await read()).toEqual([]);
  });

  it.each<[string, string | number, RegExp]>([
    ['has an error status', 503, /HTTP 503/],
    ['is another page', '<html></html>', /not the list/],
    ['is cut in the middle', list.slice(0, 1500), /not the list/],
    [
      'sends to another place to apply',
      list.replace(DEVELOPER, 'https://example.com/form'),
      /unexpected job address/,
    ],
  ])('fails when the list %s', async (_case, answer, reason) => {
    site.answer(LIST, answer);
    const error = await read().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/indatta: the list /);
    expect(String(error)).toMatch(reason);
  });

  it('fails when its only software page is not as expected', async () => {
    site.answer(DEVELOPER, page.replace('single_job_listing', 'other'));
    await expect(read()).rejects.toThrow(/indatta: 1 of 1 job pages/);
  });
});
