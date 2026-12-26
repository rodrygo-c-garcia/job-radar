import { afterEach, describe, expect, it, vi } from 'vitest';
import { aMatch, anOpening, listed } from '../../../testing/openings';
import { aPage, openPanel } from '../../../testing/panel';

afterEach(() => vi.unstubAllGlobals());

describe('OpeningList', () => {
  it('is the home', async () => {
    const { url } = await openPanel('/');
    expect(url()).toBe('/vacantes');
  });

  it('shows the groups with their openings, and counts the best ones', async () => {
    const { answerList, texts } = await openPanel('/vacantes');
    await answerList(
      [listed(1, 45), listed(2, 90), listed(3, 60)],
      [
        // The API gives the analyzed ones here too.
        anOpening({ id: 1, title: 'Vacante 1' }),
        anOpening({ id: 4, title: 'Vacante 4' }),
        anOpening({ id: 5, title: 'Vacante 5', acceptedPlace: false }),
      ],
    );
    expect(texts('h1')).toEqual(['Hay 1 vacante para aplicar ya']);
    expect(texts('h2')).toEqual([
      'Aplicá ya',
      'Podés intentar',
      'Sin aviso',
      'Sin analizar',
    ]);
    expect(texts('h3')).toEqual([
      'Vacante 2',
      'Vacante 3',
      'Vacante 1',
      'Vacante 4',
    ]);
  });

  it('writes a row, and leaves out an empty reason', async () => {
    const { answerList, page, texts } = await openPanel('/vacantes');
    const opening = anOpening({
      title: 'DESARROLLADOR .NET',
      location: 'COCHABAMBA',
      remote: true,
    });
    await answerList([
      { opening, match: aMatch({ score: 90, reason: 'Es tu stack.' }) },
      { opening: { ...opening, id: 2 }, match: aMatch({ reason: '' }) },
    ]);
    expect(texts('a')[0]).toBe(
      'Puntaje 90 Desarrollador .NET Empresa Inventada, Cochabamba, Remoto ' +
        'Es tu stack. Sin fecha de cierre',
    );
    expect(page.querySelectorAll('.reason')).toHaveLength(1);
  });

  it('keeps the filters of the URL in its links', async () => {
    const { answerList, page, texts } = await openPanel(
      '/vacantes?lugar=cochabamba&estado=todas',
    );
    await answerList(
      [listed(1, 90), listed(2, 80, { location: 'COCHABAMBA' })],
      [],
      'all',
    );
    expect(texts('h3')).toEqual(['Vacante 2']);
    expect(page.querySelector('li a')?.getAttribute('href')).toBe(
      '/vacantes/2?lugar=cochabamba&estado=todas',
    );
    expect(
      [...page.querySelectorAll('select')].map(({ value }) => value),
    ).toEqual(['cochabamba', 'todas']);
  });

  it('writes a chosen filter in the URL and applies it', async () => {
    const { answerList, page, settle, texts, url } =
      await openPanel('/vacantes');
    await answerList([
      listed(1, 90),
      listed(2, 80, { location: 'COCHABAMBA' }),
    ]);
    const place = page.querySelector('select');
    if (!place) throw new Error('No filter of place');
    place.value = 'cochabamba';
    place.dispatchEvent(new Event('change'));
    await settle();
    expect(url()).toBe('/vacantes?lugar=cochabamba');
    expect(texts('h3')).toEqual(['Vacante 2']);
  });

  it('offers to remove the filters when nothing passes them', async () => {
    const { answerList, click, texts, url } = await openPanel(
      '/vacantes?lugar=remoto',
    );
    await answerList([listed(1, 90)]);
    expect(texts('h1')).toEqual(['Hoy no hay ninguna para aplicar ya']);
    expect(texts('h2')).toEqual(['Ninguna vacante con estos filtros']);

    await click('.empty button');
    expect(url()).toBe('/vacantes');
    expect(texts('h3')).toEqual(['Vacante 1']);
  });

  it('tells an empty catalogue from an empty filter', async () => {
    const { answerList, page, texts } = await openPanel('/vacantes');
    await answerList([]);
    expect(texts('h2')).toEqual(['Todavía no hay vacantes abiertas']);
    expect(page.querySelector('.empty button')).toBeNull();
  });

  it('says when the API is down, and tries again', async () => {
    const { answerList, api, click, settle, texts } =
      await openPanel('/vacantes');
    api
      .match(() => true)[0]
      ?.flush('', { status: 502, statusText: 'Bad Gateway' });
    await settle();
    expect(texts('[role=alert]')).toEqual([
      'No pudimos leer las vacantes. Fijate que la API esté corriendo.',
    ]);
    expect(texts('h1')).toEqual(['Vacantes']);

    await click('app-load-error button');
    await answerList([listed(1, 90)]);
    expect(texts('[role=alert]')).toEqual([]);
    expect(texts('h3')).toEqual(['Vacante 1']);
  });

  it('does not show the open ones as closed when the API goes down', async () => {
    const { answerList, api, page, settle, texts } =
      await openPanel('/vacantes');
    await answerList([listed(1, 90)]);
    const status = page.querySelectorAll('select')[1];
    if (!status) throw new Error('No filter of status');
    status.value = 'cerradas';
    status.dispatchEvent(new Event('change'));
    await settle();
    api
      .expectOne('/api/analyses?status=closed&limit=100&offset=0')
      .flush('', { status: 502, statusText: 'Bad Gateway' });
    await settle();
    expect(texts('[role=alert]')).toHaveLength(1);
    expect(texts('h3')).toEqual([]);
  });

  it('reads every page, although one has fewer than it counts', async () => {
    const { api, settle, texts } = await openPanel('/vacantes');
    api
      .expectOne(({ url }) => url.startsWith('/api/openings'))
      .flush(aPage([]));
    const first = listed(1, 90);
    const second = listed(2, 80);
    api
      .expectOne('/api/analyses?status=open&limit=100&offset=0')
      .flush(
        aPage([{ ...first.match, opening: first.opening }], { total: 101 }),
      );
    api.expectOne('/api/analyses?status=open&limit=100&offset=100').flush(
      aPage([{ ...second.match, opening: second.opening }], {
        total: 101,
        offset: 100,
      }),
    );
    await settle();
    expect(texts('h3')).toEqual(['Vacante 1', 'Vacante 2']);
  });
});
