import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aJob, aPosting, aTwin } from '../../testing/openings';
import { DOWN, openPanel } from '../../testing/panel';
import { aRun, aSource } from '../../testing/sources';
import { Toaster } from '../core/toaster';

const recent = () => new Date(Date.now() - 60_000).toISOString();

describe('SourcesPage', () => {
  const lastRun = aRun({ finishedAt: '2020-01-01T15:00:00.000Z' });

  it('shows each site with its state', async () => {
    const { answerSources, page, texts } = await openPanel('/fuentes');
    await answerSources([
      aSource({
        id: 'b',
        name: 'dos.example',
        failingSince: '2020-01-01T15:00:00.000Z',
        lastRun: { ...lastRun, status: 'failed', found: 0, added: 0 },
      }),
      aSource({ id: 'a', name: 'uno.example', lastRun }),
      aSource({ id: 'c', enabled: false, nextRunAt: null, lastRun: null }),
    ]);
    expect(texts('.page-head .tag')).toEqual(['1 con problemas']);
    expect(texts('.schedule p')[0]).toBe('2 de 3 sitios prendidos');
    expect(texts('.state')).toEqual([
      'No responde desde el 1 ene 2020, último intento el 1 ene 2020 a las 11:00',
      'Funciona bien, leída el 1 ene 2020 a las 11:00',
      'Apagada, todavía no se leyó',
    ]);
    expect(
      [...page.querySelectorAll('[role=switch]')].map((one) => [
        one.getAttribute('aria-label'),
        one.getAttribute('aria-checked'),
      ]),
    ).toEqual([
      ['Leer dos.example', 'true'],
      ['Leer uno.example', 'true'],
      ['Leer empleos.example', 'false'],
    ]);
  });

  describe('the jobs of each site', () => {
    const cardsOf = (page: Element) => [
      ...page.querySelectorAll('app-source-card'),
    ];

    it('says how many fit him, and where that comes from', async () => {
      const { answerJobs, answerSources, page, texts } =
        await openPanel('/fuentes');
      await answerSources([
        aSource({ id: 'a', lastRun: aRun({ found: 32 }) }),
        aSource({ id: 'b', lastRun: aRun({ found: 1 }) }),
      ]);
      await answerJobs(
        [aPosting(1, 'a'), aPosting(2, 'a'), aPosting(3, 'a')],
        [aJob(1, 60), aJob(2, 90)],
      );
      expect(texts('.fit')).toEqual([
        '2 encajan con tu CV',
        'Ninguna para vos por ahora',
      ]);
      expect(texts('.path li')).toEqual([
        '32 publicadas',
        '3 de software en tus lugares',
        '1 publicada',
        '0 de software en tus lugares',
      ]);
      const [first, second] = cardsOf(page);
      expect(first?.textContent).not.toMatch(/Nuevas|vuelve a buscar/);
      // The one with jobs for him stands out.
      expect(first?.classList.contains('cream')).toBe(true);
      expect(second?.classList.contains('cream')).toBe(false);
    });

    it('opens the ones that fit, best score first', async () => {
      const { answerJobs, answerSources, find, texts } =
        await openPanel('/fuentes');
      await answerSources([aSource({ id: 'a' })]);
      await answerJobs(
        [aPosting(1, 'a'), aPosting(2, 'a', { title: 'PROGRAMADOR JAVA' })],
        [aJob(1, 60), aJob(2, 90)],
      );
      expect(texts('.fits li')).toEqual([
        'Puntaje 90 de 100 Programador Java',
        'Puntaje 60 de 100 Vacante 1',
      ]);
      expect(texts('.more')).toEqual([]);
      expect(find('.fits a', 'Programador Java').getAttribute('href')).toBe(
        '/vacantes/2',
      );
    });

    it('shows three, and the rest when he asks for them', async () => {
      const { answerJobs, answerSources, click, find, texts } =
        await openPanel('/fuentes');
      await answerSources([aSource({ id: 'a:1' })]);
      const ids = [1, 2, 3, 4, 5];
      await answerJobs(
        ids.map((id) => aPosting(id, 'a:1')),
        ids.map((id) => aJob(id, 90 - id)),
      );
      expect(texts('.fits li')).toHaveLength(3);
      const more = find('.more');
      expect(more.textContent.trim()).toBe('Ver 2 más');
      expect(more.getAttribute('aria-expanded')).toBe('false');
      expect(more.getAttribute('aria-label')).toBe(
        'Ver 2 más de empleos.example',
      );

      await click('.more');
      expect(texts('.fits li')).toHaveLength(5);
      expect(find('.more')).toBe(more);
      expect(more.getAttribute('aria-expanded')).toBe('true');
      expect(more.textContent.trim()).toBe('Ver menos');
      expect(document.activeElement).toBe(more);
      expect(
        document.getElementById(more.getAttribute('aria-controls') ?? '')
          ?.children,
      ).toHaveLength(5);
      await click('.more');
      expect(texts('.fits li')).toHaveLength(3);
    });

    it('does not invent a zero after a failed read', async () => {
      const { answerJobs, answerSources, texts } = await openPanel('/fuentes');
      await answerSources([
        aSource({ lastRun: aRun({ status: 'failed', found: 0 }) }),
      ]);
      await answerJobs([]);
      expect(texts('.fit')).toEqual([]);
      expect(texts('.path li')).toEqual([]);
    });

    it('works without the numbers when they cannot be loaded', async () => {
      const { answerSources, failJobs, find, texts } =
        await openPanel('/fuentes');
      await answerSources([aSource({ lastRun })]);
      await failJobs();
      expect(texts('.unknown')).toEqual([
        'No pudimos contar las que encajan con tu CV.',
      ]);
      expect(texts('.fit')).toEqual([]);
      expect(texts('.path li')).toEqual(['12 publicadas']);
      expect(texts('.state')[0]).toContain('Funciona bien');
      expect(texts('[role=alert]')).toEqual([]);
      expect(find('[role=switch]')).toBeDefined();
      expect(find('.foot button')).toBeDefined();
    });

    it('says the next read only when it is not the one of the page', async () => {
      const { answerSources, texts } = await openPanel('/fuentes');
      const nextRunAt = '2020-01-01T15:00:00.000Z';
      await answerSources([
        aSource({ id: 'a', nextRunAt }),
        aSource({ id: 'b', nextRunAt }),
        aSource({ id: 'c', nextRunAt: '2999-01-02T11:00:00.000Z' }),
      ]);
      expect(texts('.schedule app-next-read')).toEqual([
        'El radar vuelve a buscar en unos minutos',
      ]);
      expect(texts('.own-read')).toEqual([
        'El radar vuelve a buscar el 2 ene 2999 a las 7:00',
      ]);
    });

    it('counts them again when a site is read', async () => {
      const { answerJobs, answerSources, click, texts, api, settle } =
        await openPanel('/fuentes');
      await answerSources([aSource({ id: 'a', lastRun })]);
      await answerJobs([]);
      await click('.foot button');
      api.expectOne('/api/sources/a/runs').flush(null);
      await settle();
      await answerSources([aSource({ id: 'a' })]);
      await answerJobs([aPosting(1, 'a')], [aJob(1, 90)]);
      expect(texts('.fit')).toEqual(['1 encaja con tu CV']);
    });
  });

  describe('the countries', () => {
    it('are in two sections, each one in its order', async () => {
      const { answerJobs, answerSources, page, texts } =
        await openPanel('/fuentes');
      const site = (id: string, country: string | null) =>
        aSource({ id, name: `${id}.example`, country });
      await answerSources([
        site('chile', 'CL'),
        site('bolivia', 'BO'),
        site('varios', null),
        site('otro', 'BO'),
      ]);
      expect(texts('.section-head')).toEqual([
        'De Bolivia 2 sitios',
        'De otros países 2 sitios',
      ]);
      await answerJobs(
        [aPosting(1, 'otro'), aPosting(2, 'varios'), aPosting(3, 'chile')],
        [
          aJob(1, 90),
          // In the two sites of its section.
          aJob(2, 80, {}, { sameJob: [aTwin(3)] }),
        ],
      );
      expect(texts('.section-head')).toEqual([
        'De Bolivia 2 sitios, 1 vacante encaja con tu CV',
        'De otros países 2 sitios, 1 vacante encaja con tu CV',
      ]);
      const sections = [...page.querySelectorAll('section')];
      expect(
        sections.map((section) =>
          [...section.querySelectorAll('h3 .site')].map((one) =>
            one.textContent.trim(),
          ),
        ),
      ).toEqual([
        ['otro', 'bolivia'],
        ['chile', 'varios'],
      ]);
      expect(texts('.from')).toEqual(['Chile', 'Varios países']);
      expect(texts('.path li')).toEqual([
        ...['12 publicadas', '1 de software en tus lugares'],
        ...['12 publicadas', '0 de software en tus lugares'],
        ...['12 publicadas', '1 de software en tus lugares'],
        ...['12 publicadas', '1 de software en tus lugares'],
      ]);
    });

    it.each([
      ['failed', aRun({ status: 'failed', found: 0 })],
      ['missing', null],
    ])('have no zero with a %s read', async (_, unread) => {
      const { answerJobs, answerSources, texts } = await openPanel('/fuentes');
      await answerSources([
        aSource({ id: 'a', lastRun: unread }),
        aSource({ id: 'b' }),
        aSource({ id: 'c', country: 'CL' }),
      ]);
      await answerJobs([]);
      expect(texts('.section-head')).toEqual([
        'De Bolivia 2 sitios',
        'De otros países 1 sitio, ninguna vacante encaja con tu CV',
      ]);
    });

    it('count the ones that are known although a read failed', async () => {
      const { answerJobs, answerSources, texts } = await openPanel('/fuentes');
      await answerSources([
        aSource({ id: 'a', lastRun: aRun({ status: 'failed', found: 0 }) }),
        aSource({ id: 'b' }),
      ]);
      await answerJobs([aPosting(1, 'b')], [aJob(1, 90)]);
      expect(texts('.section-head')).toEqual([
        'De Bolivia 2 sitios, 1 vacante encaja con tu CV',
      ]);
    });

    it('have no section without sites', async () => {
      const { answerSources, texts } = await openPanel('/fuentes');
      await answerSources([aSource()]);
      expect(texts('h2')).toEqual(['De Bolivia']);
    });
  });

  describe('the order of the sites', () => {
    const list = [
      aSource({ id: 'none', name: 'none', url: 'https://a.example' }),
      aSource({
        id: 'off',
        name: 'off',
        url: 'https://a.example',
        enabled: false,
      }),
      aSource({ id: 'fits', name: 'fits', url: 'https://a.example' }),
      aSource({
        id: 'down',
        name: 'down',
        url: 'https://a.example',
        failingSince: '2020-01-01T15:00:00.000Z',
      }),
    ];

    async function openList() {
      const panel = await openPanel('/fuentes');
      await panel.answerSources(list);
      await panel.answerJobs([aPosting(1, 'fits')], [aJob(1, 90)]);
      return panel;
    }

    it('has first what matters most', async () => {
      const { texts } = await openList();
      expect(texts('h3 .site')).toEqual(['down', 'fits', 'none', 'off']);
    });

    it('does not take a card away from who uses it', async () => {
      const { answerSources, api, click, settle, texts } = await openList();
      await click('[aria-label="Leer fits"]');
      expect(texts('h3 .site')).toEqual(['down', 'fits', 'none', 'off']);
      api.expectOne('/api/sources/fits').flush({ enabled: false });
      await settle();
      // It ends well, and another one is new.
      await answerSources([
        aSource({ ...list[0], id: 'new', name: 'new' }),
        ...list.map((one) => ({
          ...one,
          failingSince: null,
          enabled: one.id !== 'fits',
        })),
      ]);
      expect(texts('h3 .site')).toEqual(['down', 'fits', 'none', 'off', 'new']);
    });

    it('is the one of now in the next visit', async () => {
      const { answerJobs, answerSources, go, texts } = await openList();
      await go('/perfil');
      await go('/fuentes');
      await answerSources(list.map((one) => ({ ...one, failingSince: null })));
      await answerJobs([aPosting(1, 'none')], [aJob(1, 90)]);
      expect(texts('h3 .site')).toEqual(['none', 'fits', 'down', 'off']);
    });
  });

  describe('the filters', () => {
    const site = (id: string, changes: Parameters<typeof aSource>[0] = {}) =>
      aSource({ id, name: `${id}.example`, ...changes });
    const LIST = [
      site('uno'),
      site('dos'),
      site('cero'),
      site('lejos', { country: null }),
      site('off', { enabled: false }),
    ];

    async function openList(address = '') {
      const panel = await openPanel(`/fuentes${address}`);
      await panel.answerSources(LIST);
      await panel.answerJobs(
        [aPosting(1, 'uno'), aPosting(2, 'dos'), aPosting(3, 'dos')],
        [aJob(1, 90), aJob(2, 80), aJob(3, 70)],
      );
      return { ...panel, names: () => panel.texts('h3 .site') };
    }
    const offered = (page: Element) =>
      [...page.querySelectorAll('#donde option')].map((option) =>
        option.textContent.replace(/\s+/g, ' ').trim(),
      );

    it('are the bar of the list, with how many sites he will see', async () => {
      const { names, page, texts } = await openList();
      expect(names()).toEqual(['dos', 'uno', 'cero', 'off', 'lejos']);
      const search = page.querySelector<HTMLInputElement>('[type=search]');
      expect(search?.placeholder).toBe('Nombre del sitio');
      expect(texts('label[for=donde]')).toEqual(['¿De dónde?']);
      expect(texts('#donde button')).toEqual(['Cualquier país']);
      expect(offered(page)).toEqual([
        'Cualquier país, 5 sitios',
        'Bolivia, 4 sitios',
        'Otros países, 1 sitio',
      ]);
      expect(texts('.pills button')).toEqual([
        'Todas 5',
        'Para vos 2',
        'Ninguna para vos 2',
        'Con problemas 0',
        'Apagadas 1',
      ]);
      expect(texts('[aria-pressed=true]')).toEqual(['Todas 5']);
      expect(texts('.wide > [role=status]')).toEqual(['5 sitios en la lista']);
    });

    it('go to the address, together, and change nothing of the head', async () => {
      const { click, names, page, settle, texts, url } = await openList();
      const head = texts('.page-head');
      const select = page.querySelector('select')!;
      select.value = 'bo';
      select.dispatchEvent(new Event('change'));
      await settle();
      expect(url()).toBe('/fuentes?pais=bo');
      await click('.pills button', 'Para vos');
      expect(url()).toBe('/fuentes?pais=bo&ver=para-vos');
      expect(names()).toEqual(['dos', 'uno']);
      const search = page.querySelector<HTMLInputElement>('[type=search]')!;
      search.focus();
      search.value = 'UNO';
      search.dispatchEvent(new Event('input'));
      await settle();
      expect(url()).toBe('/fuentes?pais=bo&ver=para-vos&q=UNO');
      expect(names()).toEqual(['uno']);
      expect(document.activeElement).toBe(search);
      expect(texts('.section-head')).toEqual([
        'De Bolivia 1 sitio, 1 vacante encaja con tu CV',
      ]);
      expect(texts('.wide > [role=status]')).toEqual(['1 sitio en la lista']);
      expect(texts('.page-head')).toEqual(head);
      search.value = '';
      search.dispatchEvent(new Event('input'));
      await settle();
      await click('.pills button', 'Todas');
      expect(url()).toBe('/fuentes?pais=bo');
    });

    it('come from the address, and what is not known is ignored', async () => {
      const { go, names, page, texts } = await openList(
        '?pais=otros&q=LEJOS&ver=nada',
      );
      expect(names()).toEqual(['lejos']);
      expect(page.querySelector('select')?.value).toBe('otros');
      expect(texts('[aria-pressed=true]')).toEqual(['Todas 1']);
      await go('/fuentes?pais=marte');
      expect(names()).toHaveLength(5);
    });

    it('keep the order that is held', async () => {
      const { answerSources, api, click, names, settle } = await openList();
      await click('[aria-label="Leer dos.example"]');
      api.expectOne('/api/sources/dos').flush({ enabled: false });
      await settle();
      await answerSources(
        LIST.map((one) =>
          one.id === 'dos' ? { ...one, enabled: false } : one,
        ),
      );
      await click('.pills button', 'Apagadas');
      expect(names()).toEqual(['dos', 'off']);
      await click('.pills button', 'Todas');
      expect(names()).toEqual(['dos', 'uno', 'cero', 'off', 'lejos']);
    });

    it('do not take away the card that he turns off, until he changes one', async () => {
      const { answerSources, api, click, find, names, settle, texts } =
        await openList('?ver=para-vos');
      expect(names()).toEqual(['dos', 'uno']);
      const button = find('[aria-label="Leer dos.example"]');
      await click('[aria-label="Leer dos.example"]');
      api.expectOne('/api/sources/dos').flush({ enabled: false });
      await settle();
      await answerSources(
        LIST.map((one) =>
          one.id === 'dos' ? { ...one, enabled: false } : one,
        ),
      );
      expect(names()).toEqual(['dos', 'uno']);
      expect(document.activeElement).toBe(button);
      expect(find('[aria-label="Leer dos.example"]')).toBe(button);
      // The numbers are the ones of now.
      expect(texts('.pills button')).toContain('Para vos 1');
      expect(texts('.pills button')).toContain('Apagadas 2');

      await click('.pills button', 'Todas');
      await click('.pills button', 'Para vos');
      expect(names()).toEqual(['uno']);
    });

    it('say why nothing passes, and show all again', async () => {
      const { click, find, names, texts, url } = await openList(
        '?q=nada&pais=bo&ver=apagadas',
      );
      expect(names()).toEqual([]);
      expect(texts('.empty')).toEqual([
        'No hay fuentes apagadas de Bolivia con «nada» ' +
          'Ningún sitio tiene ese nombre. Ver todas las fuentes',
      ]);
      expect(texts('.wide > [role=status]')).toEqual(['0 sitios en la lista']);
      await click('.empty button');
      expect(url()).toBe('/fuentes');
      expect(names()).toHaveLength(5);
      expect(document.activeElement).toBe(find('#sitios-bolivia'));
    });

    it('do not say a number of the jobs before they are known', async () => {
      const { answerJobs, answerSources, page, texts } = await openPanel(
        '/fuentes?ver=para-vos',
      );
      await answerSources(LIST);
      expect(texts('.pills button')).toEqual([
        'Todas 5',
        'Para vos',
        'Ninguna para vos',
        'Con problemas 0',
        'Apagadas 1',
      ]);
      expect(offered(page)).toEqual([
        'Cualquier país',
        'Bolivia',
        'Otros países',
      ]);
      expect(texts('.empty')).toEqual([]);
      expect(page.querySelectorAll('.skeleton .card')).toHaveLength(6);
      expect(texts('.wide > [role=status]')).toEqual([
        'Contando las que encajan con tu CV…',
      ]);
      await answerJobs([aPosting(1, 'uno')], [aJob(1, 90)]);
      expect(texts('h3 .site')).toEqual(['uno']);
      expect(page.querySelectorAll('.skeleton')).toHaveLength(0);
    });

    it('say that the jobs could not be counted, and not that there are none', async () => {
      const { answerSources, click, failJobs, texts } = await openPanel(
        '/fuentes?ver=ninguna-para-vos',
      );
      await answerSources(LIST);
      await failJobs();
      expect(texts('.empty h2')).toEqual([
        'No pudimos contar las que encajan con tu CV',
      ]);
      expect(texts('.wide > [role=status]')).toEqual([
        'No pudimos contar las que encajan con tu CV',
      ]);
      await click('.empty button');
      expect(texts('h3 .site')).toHaveLength(5);
    });
  });

  describe('while the sites are on their way', () => {
    it('has their shape, and what is already known', async () => {
      const { answerJobs, answerSources, find, page, shapes, texts } =
        await openPanel('/fuentes?q=uno&pais=bo&ver=apagadas');
      expect(texts('[role=status]')).toEqual(['Leyendo las fuentes…']);
      expect(shapes()).toBeGreaterThan(0);
      expect(page.querySelectorAll('.skeleton .card')).toHaveLength(6);
      const bar = find('app-filter-bar');
      expect(bar.hasAttribute('inert')).toBe(true);
      expect(bar.querySelector('input')?.value).toBe('uno');
      expect(find('#donde button').textContent).toBe('Bolivia');
      expect(texts('.pills button')).toEqual([
        'Todas',
        'Para vos',
        'Ninguna para vos',
        'Con problemas',
        'Apagadas',
      ]);
      expect(texts('[aria-pressed=true]')).toEqual(['Apagadas']);

      await answerSources([aSource({ name: 'uno.example', enabled: false })]);
      expect(page.querySelectorAll('.skeleton .card')).toHaveLength(0);
      expect(find('app-filter-bar')).toBe(bar);
      expect(bar.hasAttribute('inert')).toBe(false);
      // Only the line of its card with the jobs that fit him.
      expect(page.querySelectorAll('app-source-card .skeleton')).toHaveLength(
        1,
      );
      expect(shapes()).toBe(1);
      expect(texts('app-source-card')[0]).toContain(
        'Contando las que encajan con tu CV…',
      );
      await answerJobs([]);
      expect(shapes()).toBe(0);
    });

    it('has none after a failure', async () => {
      const { api, failJobs, page, settle, shapes } =
        await openPanel('/fuentes');
      api.expectOne('/api/sources').flush('', DOWN);
      await failJobs();
      await settle();
      expect(shapes()).toBe(0);
      expect(page.querySelector('app-filter-bar')).toBeNull();
    });

    it('has none in the cards when the jobs cannot be counted', async () => {
      const { answerSources, failJobs, shapes } = await openPanel('/fuentes');
      await answerSources([aSource()]);
      await failJobs();
      expect(shapes()).toBe(0);
    });

    it('keeps the ones of before while it reads them again', async () => {
      const { answerJobs, answerSources, api, go, shapes, texts } =
        await openPanel('/fuentes');
      await answerSources([aSource({ name: 'uno.example' })]);
      await answerJobs([]);
      await go('/');
      await go('/fuentes');
      expect(api.match(() => true).length).toBeGreaterThan(0);
      expect(shapes()).toBe(0);
      expect(texts('h3 .site')).toEqual(['uno']);
    });
  });

  it('opens each site in another tab, also when it is off', async () => {
    const { answerSources, page } = await openPanel('/fuentes');
    await answerSources([aSource({ name: 'uno.example', enabled: false })]);
    const link = page.querySelector<HTMLAnchorElement>('h3 a');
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
    const link = page.querySelector<HTMLAnchorElement>('h3 a');
    expect(link?.href).toBe('https://www.uno.example/empleos');
    expect(link?.textContent).toContain('uno');
    expect(link?.textContent).toContain('.example');
  });

  it('shows the site of a source whose name is not an address', async () => {
    const { answerSources, texts } = await openPanel('/fuentes');
    await answerSources([
      aSource({ name: 'Inventada', url: 'https://www.jobs.example/inventada' }),
    ]);
    expect(texts('h3 .site')).toEqual(['Inventada']);
    expect(texts('h3 .domain')).toEqual(['jobs.example']);
  });

  it('has a building for a company, and a globe for a site of many', async () => {
    const { answerSources, page } = await openPanel('/fuentes');
    await answerSources([
      aSource({ id: 'evaluar:uno', name: 'uno.evaluar.com' }),
      aSource({ id: 'dos', name: 'dos.example' }),
      aSource({ id: 'trabajito', name: 'trabajito.com.bo' }),
      aSource({ id: 'getonbrd', name: 'getonbrd.com' }),
      aSource({ id: 'himalayas', name: 'himalayas.app' }),
    ]);
    const icons = [...page.querySelectorAll('.kind app-icon')].map(
      (icon) => icon.innerHTML,
    );
    expect(icons[1]).toBe(icons[0]);
    expect(icons[2]).not.toBe(icons[0]);
    expect(icons[3]).toBe(icons[2]);
    expect(icons[4]).toBe(icons[2]);
  });

  it('turns one off at once', async () => {
    const { answerSources, api, click, texts } = await openPanel('/fuentes');
    await answerSources([aSource({ id: 'a' })]);
    await click('[role=switch]');
    expect(texts('.state')[0]).toMatch(/^Apagada, leída por última vez /);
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
    expect(texts('.state')[0]).toMatch(/^Funciona bien, leída /);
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
      expect(texts('.state')[0]).toMatch(/^Funciona bien, leída /);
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
