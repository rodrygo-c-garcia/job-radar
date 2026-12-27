import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DOWN, openPanel } from '../../testing/panel';
import { aRun, aSource } from '../../testing/sources';
import { Toaster } from '../core/toaster';

const recent = () => new Date(Date.now() - 60_000).toISOString();

describe('SourcesPage', () => {
  it('shows each site with its state', async () => {
    const { answerSources, page, texts } = await openPanel('/fuentes');
    await answerSources([
      aSource({ id: 'a', name: 'uno.example' }),
      aSource({
        id: 'b',
        name: 'dos.example',
        failingSince: '2020-01-01T15:00:00.000Z',
        lastRun: aRun({ status: 'failed', found: 0, added: 0 }),
      }),
      aSource({ id: 'c', enabled: false, nextRunAt: null }),
    ]);
    expect(texts('.page-head .tag')).toEqual(['1 con problemas']);
    expect(texts('.schedule p')[0]).toBe('2 de 3 sitios prendidos');
    expect(texts('.state')).toEqual([
      'Funciona bien',
      'No responde desde el 1 ene 2020',
      'Apagada',
    ]);
    const values = [...page.querySelectorAll('app-source-card')].map((card) =>
      [...card.querySelectorAll('dd')].map((value) => value.textContent.trim()),
    );
    expect(values[0]?.slice(1, 3)).toEqual(['12', '1']);
    // Nothing was counted, which is not zero.
    expect(values[1]?.slice(1, 3)).toEqual(['Sin datos', 'Sin datos']);
    expect(
      [...page.querySelectorAll('[role=switch]')].map((one) => [
        one.getAttribute('aria-label'),
        one.getAttribute('aria-checked'),
      ]),
    ).toEqual([
      ['Leer uno.example', 'true'],
      ['Leer dos.example', 'true'],
      ['Leer empleos.example', 'false'],
    ]);
  });

  it('opens each site in another tab, also when it is off', async () => {
    const { answerSources, page } = await openPanel('/fuentes');
    await answerSources([aSource({ name: 'uno.example', enabled: false })]);
    const link = page.querySelector<HTMLAnchorElement>('h2 a');
    expect(link?.href).toBe('https://uno.example/');
    expect(link?.target).toBe('_blank');
    expect(link?.rel).toBe('noopener');
    expect(link?.getAttribute('aria-label')).toBe(
      'Abrir uno.example en otra pestaña',
    );
  });

  it('opens the page of the jobs when it is not in the name', async () => {
    const { answerSources, page } = await openPanel('/fuentes');
    await answerSources([
      aSource({ name: 'uno.example', url: 'https://www.uno.example/empleos' }),
    ]);
    const link = page.querySelector<HTMLAnchorElement>('h2 a');
    expect(link?.href).toBe('https://www.uno.example/empleos');
    expect(link?.textContent).toContain('uno');
    expect(link?.textContent).toContain('.example');
  });

  it('shows the site of a source whose name is not an address', async () => {
    const { answerSources, texts } = await openPanel('/fuentes');
    await answerSources([
      aSource({ name: 'Inventada', url: 'https://www.jobs.example/inventada' }),
    ]);
    expect(texts('h2 .site')).toEqual(['Inventada']);
    expect(texts('h2 .domain')).toEqual(['jobs.example']);
  });

  it('has a building for a company, and a globe for a site of many', async () => {
    const { answerSources, page } = await openPanel('/fuentes');
    await answerSources([
      aSource({ id: 'evaluar:uno', name: 'uno.evaluar.com' }),
      aSource({ id: 'dos', name: 'dos.example' }),
      aSource({ id: 'trabajito', name: 'trabajito.com.bo' }),
    ]);
    const icons = [...page.querySelectorAll('.kind app-icon')].map(
      (icon) => icon.innerHTML,
    );
    expect(icons[1]).toBe(icons[0]);
    expect(icons[2]).not.toBe(icons[0]);
  });

  it('turns one off at once', async () => {
    const { answerSources, api, click, texts } = await openPanel('/fuentes');
    await answerSources([aSource({ id: 'a' })]);
    await click('[role=switch]');
    expect(texts('.state')).toEqual(['Apagada']);
    expect(texts('.foot')).toEqual(['Guardando el cambio']);
    expect(api.expectOne('/api/sources/a').request.body).toEqual({
      enabled: false,
    });
  });

  it('says why one cannot be read, and does not ask for it', async () => {
    const { answerSources, api, click, find, texts } =
      await openPanel('/fuentes');
    await answerSources([
      aSource({ id: 'a', lastRun: aRun({ finishedAt: recent() }) }),
    ]);
    expect(texts('.foot')).toEqual(['Podés repetirla en 14 min']);
    const button = find('.foot button');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const reason = document.getElementById(
      button.getAttribute('aria-describedby') ?? '',
    );
    expect(reason?.textContent).toBe('Podés repetirla en 14 min');
    await click('.foot button');
    api.expectNone('/api/sources/a/runs');
  });

  it('reads one, and keeps the focus on its button', async () => {
    const { answerSources, api, click, find, settle, texts } =
      await openPanel('/fuentes');
    await answerSources([aSource({ id: 'a' }), aSource({ id: 'b' })]);
    await click('.foot button');
    api.expectOne('/api/sources/a/runs').flush(null);
    await settle();
    await answerSources([
      aSource({ id: 'a', isRunning: true }),
      aSource({ id: 'b' }),
    ]);
    expect(texts('.state')[0]).toBe('Leyendo ahora');
    expect(texts('.foot')).toEqual([
      'Puede tardar un minuto',
      'Esperá a que termine la otra',
    ]);
    expect(document.activeElement).toBe(find('.foot button'));
  });

  it('says when the API is down, and tries again', async () => {
    const { answerSources, api, click, settle, texts } =
      await openPanel('/fuentes');
    api.expectOne('/api/sources').flush('', DOWN);
    await settle();
    expect(texts('[role=alert]')).toEqual([
      'No pudimos leer las fuentes. Fijate que la API esté corriendo.',
    ]);
    await click('app-load-error button');
    await answerSources([aSource()]);
    expect(texts('[role=alert]')).toEqual([]);
    expect(texts('.state')).toEqual(['Funciona bien']);
  });

  describe('while one is being read', () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    const reading = aSource({ id: 'a', isRunning: true });

    /** With the clock in the hands of the test. */
    async function openReading() {
      const panel = await openPanel('/fuentes');
      vi.useFakeTimers();
      const pass = async (ms: number) => {
        await vi.advanceTimersByTimeAsync(ms);
        TestBed.tick();
        await vi.advanceTimersByTimeAsync(0);
        TestBed.tick();
      };
      const asked = () => panel.api.match('/api/sources');
      const [first] = asked();
      first?.flush([reading]);
      await pass(0);
      return { ...panel, asked, pass };
    }

    it('asks 2 seconds after each answer, until it ends', async () => {
      const { asked, pass, texts } = await openReading();
      await pass(1900);
      expect(asked()).toHaveLength(0);
      await pass(100);
      const [second] = asked();
      expect(second).toBeDefined();

      // A slow answer is not asked for again.
      await pass(10_000);
      expect(asked()).toHaveLength(0);
      second?.flush([aSource({ id: 'a' })]);
      await pass(0);
      expect(texts('.state')).toEqual(['Funciona bien']);
      await pass(60_000);
      expect(asked()).toHaveLength(0);
      // The user did not ask for it.
      expect(TestBed.inject(Toaster).toast()).toBeNull();
    });

    it('goes on after a failure', async () => {
      const { asked, pass } = await openReading();
      await pass(2000);
      asked()[0]?.flush('', DOWN);
      await pass(0);
      await pass(2000);
      expect(asked()).toHaveLength(1);
    });

    it('stops while the page is hidden', async () => {
      const { asked, pass } = await openReading();
      const isHidden = vi.spyOn(document, 'hidden', 'get');
      isHidden.mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      await pass(20_000);
      expect(asked()).toHaveLength(0);

      isHidden.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      await pass(0);
      await pass(2000);
      expect(asked()).toHaveLength(1);
    });

    it('stops when the user leaves', async () => {
      const { asked, leave, pass } = await openReading();
      leave();
      await pass(20_000);
      expect(asked()).toHaveLength(0);
    });
  });
});
