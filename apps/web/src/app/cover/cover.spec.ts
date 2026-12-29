import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { aJob } from '../../testing/openings';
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

  it('goes to the desk when several close today', async () => {
    const { answerOpen, page, texts } = await openPanel('/');
    await answerOpen([aJob(1, 90, closesToday()), aJob(2, 50, closesToday())]);
    expect(texts('.ways .circle-link')).toEqual(['2 cierran hoy']);
    expect(page.querySelector('.ways .circle-link')?.getAttribute('href')).toBe(
      '/vacantes',
    );
  });

  it('asks only for the open jobs and the sources', async () => {
    const { answerOpen, answerSources, api } = await openPanel('/');
    await answerSources([]);
    await answerOpen([]);
    api.verify();
  });

  it('keeps the title and the button when the API is down', async () => {
    const { api, page, settle, texts } = await openPanel('/');
    for (const request of api.match(() => true)) {
      if (!request.cancelled) request.flush('', DOWN);
    }
    await settle();
    expect(texts('h1')).toEqual(['Job Radar']);
    expect(texts('a')).toEqual(['Ver tus vacantes']);
    expect(texts('.foot')).toEqual(['']);
    expect(page.querySelector('[role=alert]')).toBeNull();
  });
});
