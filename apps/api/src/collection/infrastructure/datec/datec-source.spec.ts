import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asStored,
  FakeSite,
  readSourceFixture,
} from '../../../../test/support/fake-site.js';
import type { Opening } from '../../../openings/application/use-cases/register-openings.use-case.js';
import { SourceReadError } from '../../application/ports/job-source.port.js';
import { DatecSource } from './datec-source.js';

const NOW = new Date('2026-12-26T12:00:00Z');
const SITE = 'https://www.datec.com.bo';
const LIST = `${SITE}/wp-json/wp/v2/carreras?per_page=100&page=1`;
const ENGINEER = `${SITE}/carreras/ingeniero-de-desarrollo-e-integracion-de-software-atm/`;
const careers = readSourceFixture('datec/careers.fixture.json');
const page = readSourceFixture('datec/job-page.fixture.html');

describe('DatecSource', () => {
  let site: FakeSite;
  let stored: Opening[];
  const logger = { warn: vi.fn() };

  beforeEach(() => {
    site = new FakeSite().answer(ENGINEER, page);
    publish(careers);
    stored = [];
    logger.warn.mockReset();
  });

  function publish(body: string, total = 2) {
    site.answer(
      LIST,
      () =>
        new Response(body, {
          headers: { 'X-WP-Total': String(total), 'X-WP-TotalPages': '1' },
        }),
    );
  }

  const create = () =>
    new DatecSource(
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
      id: 'datec',
      name: 'datec.com.bo',
      url: `${SITE}/carreras-inicio/`,
    });
  });

  it('returns every job, with the place of the ones of software', async () => {
    const openings = await read();
    expect(openings).toHaveLength(2);
    expect(openings).toContainEqual({
      sourceId: 'datec',
      externalId: '21420',
      title: 'Ingeniero de Desarrollo e Integración de Software ATM',
      company: 'Datec',
      location: 'Santa Cruz, La Paz',
      country: 'BO',
      remote: false,
      description: [
        'EL RETO',
        '',
        'Texto inventado & breve.',
        '',
        '- Primer requisito',
        '- Escribir a [email]',
      ].join('\n'),
      postedAt: new Date('2026-12-04T19:04:49Z'),
      closesAt: null,
      url: ENGINEER,
      sourceUpdatedAt: new Date('2026-12-04T19:05:48Z'),
    });
    expect(openings).toContainEqual(
      expect.objectContaining({ title: 'Recepcionista', location: '' }),
    );
    expect(site.visits).toEqual([LIST, ENGINEER]);
  });

  it('visits a page again only when its job changed', async () => {
    const first = await read();
    stored = asStored(first, NOW);
    site.takeVisits();
    expect(await read()).toEqual(expect.arrayContaining(first));
    expect(site.takeVisits()).toEqual([LIST]);

    publish(careers.replace('2026-12-04T19:05:48', '2026-12-20T10:00:00'));
    site.answer(ENGINEER, page.replace('Santa Cruz, La Paz', 'Montero'));
    expect(await read()).toContainEqual(
      expect.objectContaining({ externalId: '21420', location: 'Montero' }),
    );
    expect(site.visits).toEqual([LIST, ENGINEER]);
  });

  it('fails when its only software page has no place, and says it', async () => {
    site.answer(ENGINEER, page.replace('Base:', ''));
    await expect(read()).rejects.toThrow(/1 of 1 job pages have no.* place/);
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      `datec: left out ${ENGINEER}, it has no readable place`,
    );
  });

  it('returns an empty list when the site honestly has no jobs', async () => {
    publish('[]', 0);
    expect(await read()).toEqual([]);
  });

  it('fails when the list is short or not as expected', async () => {
    publish(careers, 3);
    const error = await read().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SourceReadError);
    expect(String(error)).toMatch(/datec: incomplete read, got 2 of 3/);
    publish(careers.replace('"modified_gmt"', '"other"'));
    await expect(read()).rejects.toThrow(/^datec: page 1.*modified_gmt/s);
    site.answer(LIST, 503);
    await expect(read()).rejects.toThrow(/^datec: page 1 answered HTTP 503/);
  });
});
