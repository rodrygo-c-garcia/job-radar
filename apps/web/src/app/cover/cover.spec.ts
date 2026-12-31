import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { abroad, aJob, forLatam } from '../../testing/openings';
import { DOWN, openPanel } from '../../testing/panel';
import { aSource } from '../../testing/sources';
import { Profile } from '../profile/profile';

const closesToday = () => ({
  // The last moment of the day in Bolivia, whatever the hour of the test.
  closesAt: new Date(
    Math.floor((Date.now() - 4 * 3_600_000) / 86_400_000) * 86_400_000 +
      28 * 3_600_000 -
      1,
  ).toISOString(),
});

describe('Cover', () => {
  it('is the first page, with the name and what to do today', async () => {
    const { answerOpen, answerSources, api, page, settle, texts, url } =
      await openPanel('/');
    expect(url()).toBe('/');
    expect(texts('h1')).toEqual(['Job Radar']);
    TestBed.inject(Profile).refresh();
    TestBed.tick();
    api.expectOne('/api/profile').flush({ displayName: 'Ana' });
    await settle();
    expect(texts('h1')).toEqual(['Job Radar para Ana']);

    await answerOpen(
      [
        aJob(1, 90),
        aJob(2, 80),
        aJob(3, 60, closesToday()),
        aJob(4, 45, closesToday()),
      ],
      [aJob(5, null, closesToday())],
    );
    expect(texts('.button')).toEqual(['Ver las 2 para aplicar ya']);
    expect(page.querySelector('.button')?.getAttribute('href')).toBe(
      '/vacantes',
    );
    expect(texts('.ways .circle-link')).toEqual(['Una cierra hoy']);
    expect(page.querySelector('.ways .circle-link')?.getAttribute('href')).toBe(
      '/vacantes/3',
    );

    await answerSources([
      aSource({ nextRunAt: '2020-01-01T00:00:00.000Z' }),
      aSource({ id: 'b', enabled: false }),
    ]);
    expect(texts('.foot > p')).toEqual(['1 sitio de empleo revisado']);
    expect(texts('.foot app-next-read')).toEqual([
      'El radar vuelve a buscar en unos minutos',
    ]);
    expect(page.querySelector('.last-read')?.getAttribute('href')).toBe(
      '/fuentes',
    );
  });

  it('leaves the ones of no use out of the radar', async () => {
    const { answerOpen, page } = await openPanel('/');
    await answerOpen([aJob(1, 90), aJob(2, 34)]);
    expect(page.querySelectorAll('app-radar-screen circle.dot')).toHaveLength(
      1,
    );
  });

  it('goes to the desk when several close today', async () => {
    const { answerOpen, page, texts } = await openPanel('/');
    await answerOpen([aJob(1, 90, closesToday()), aJob(2, 50, closesToday())]);
    expect(texts('.ways .circle-link')).toEqual(['2 cierran hoy']);
    expect(page.querySelector('.ways .circle-link')?.getAttribute('href')).toBe(
      '/vacantes',
    );
  });

  it('says how many are of other countries, and goes to their list', async () => {
    const { answerList, answerOpen, click, find, page, settle, texts, url } =
      await openPanel('/');
    HTMLElement.prototype.scrollIntoView = () => {};
    const jobs = [
      aJob(1, 90),
      aJob(2, 80, abroad(['CL'])),
      aJob(3, 80, forLatam('PE')),
    ];
    await answerOpen(jobs);
    expect(texts('.places a')).toEqual([
      '1 en Bolivia',
      '2 remotas de otros países',
    ]);
    expect(page.querySelector('.places a')?.getAttribute('href')).toBe(
      '/vacantes?pais=bo#todas',
    );
    await click('.places a', 'otros países');
    // The page of the list is loaded only now.
    await vi.waitFor(() => find('app-desk'));
    await settle();
    await answerList(jobs);
    // Without what took him to the list, to come back where he was.
    expect(url()).toBe('/vacantes?pais=otros');
    expect(texts('h4')).toEqual(['Vacante 2', 'Vacante 3']);
    expect(document.activeElement).toBe(find('#todas'));
  });

  it('is as before without jobs of other countries', async () => {
    const { answerOpen, page } = await openPanel('/');
    await answerOpen([aJob(1, 90)]);
    expect(page.querySelector('.places')).toBeNull();
  });

  it('asks only for the open jobs and the sources', async () => {
    const { answerOpen, answerSources, api } = await openPanel('/');
    await answerSources([]);
    await answerOpen([]);
    api.verify();
  });

  it('has the shape of what comes late, and not of the rest', async () => {
    const { answerOpen, answerSources, api, page, settle, shapes, texts } =
      await openPanel('/');
    TestBed.inject(Profile).refresh();
    TestBed.tick();
    expect(texts('h1')).toEqual(['Job Radar']);
    expect(texts('.button')).toEqual(['Ver tus vacantes']);
    expect(page.querySelectorAll('h1 .skeleton')).toHaveLength(1);
    expect(page.querySelectorAll('.ways .skeleton')).toHaveLength(1);
    expect(page.querySelectorAll('.foot .skeleton').length).toBeGreaterThan(0);

    api.expectOne('/api/profile').flush({ displayName: 'Ana' });
    await settle();
    expect(page.querySelectorAll('h1 .skeleton')).toHaveLength(0);
    await answerOpen([aJob(1, 90)]);
    expect(page.querySelectorAll('.ways .skeleton')).toHaveLength(0);
    await answerSources([aSource()]);
    expect(shapes()).toBe(0);
  });

  it('keeps the title and the button when the API is down', async () => {
    const { api, page, settle, shapes, texts } = await openPanel('/');
    for (const request of api.match(() => true)) {
      if (!request.cancelled) request.flush('', DOWN);
    }
    await settle();
    expect(texts('h1')).toEqual(['Job Radar']);
    expect(texts('a')).toEqual(['Ver tus vacantes']);
    expect(texts('.foot')).toEqual(['']);
    expect(shapes()).toBe(0);
    expect(page.querySelector('[role=alert]')).toBeNull();
  });
});
