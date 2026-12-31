import { Title } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  abroad,
  aJob,
  anExplanation,
  anOpening,
  aTwin,
  daysAgo,
} from '../../../testing/openings';
import { DOWN, openPanel } from '../../../testing/panel';
import { Toaster } from '../../core/toaster';
import type { Explanation, Requirement } from '../domain/explanation';
import type { Job, Opening } from '../domain/opening';

const NOT_FOUND = { status: 404, statusText: 'Not Found' };

const requirement: Requirement = {
  text: 'Java',
  kind: 'technology',
  importance: 'required',
  status: 'met',
  evidence: 'Java en Tienda Inventada',
};

async function openAnalyzed(
  explanation: Partial<Explanation> = {},
  opening: Partial<Opening> = {},
  marks: Partial<Pick<Job, 'mark' | 'sameJob'>> = {},
) {
  const panel = await openPanel('/vacantes/1?lugar=remoto');
  panel.api.expectOne('/api/analyses/1').flush({
    ...anExplanation(explanation),
    opening: anOpening(opening),
    // Seen, so that opening it changes nothing.
    mark: { status: 'seen', reason: null },
    sameJob: [],
    ...marks,
  });
  await panel.settle();
  return panel;
}

describe('OpeningDetail', () => {
  it('shows the opening with its score, and goes back with the filters', async () => {
    const { find, page, texts } = await openAnalyzed(
      {},
      { title: 'DESARROLLADOR BACKEND' },
    );
    expect(texts('h1')).toEqual(['Desarrollador Backend']);
    expect(texts('header .tag')).toEqual(['Aplicá ya']);
    expect(texts('.score app-score-ring')).toEqual(['Puntaje 90 de 100']);
    expect(texts('app-job-facts')[0]).toMatch(
      /^Empresa Inventada , Santa Cruz , Publicada .+, el 1 dic.* , Sin fecha/,
    );
    expect(texts('.reason')).toEqual(['Usás casi todo lo que piden.']);
    expect(page.querySelector('.back')?.getAttribute('href')).toBe(
      '/vacantes?lugar=remoto',
    );
    expect(TestBed.inject(Title).getTitle()).toBe(
      'Desarrollador Backend | Job Radar',
    );
    const posting = find('.actions a') as HTMLAnchorElement;
    expect(posting.href).toBe('https://www.empleos.example/aviso/1');
    expect(posting.rel).toBe('noopener');
    expect(posting.target).toBe('_blank');
  });

  describe('while it is on its way', () => {
    it('has its shape, which goes away with the data', async () => {
      const { api, page, settle, shapes, texts } =
        await openPanel('/vacantes/1');
      expect(shapes()).toBeGreaterThan(0);
      expect(texts('[role=status]')).toEqual(['Leyendo la vacante…']);
      expect(page.querySelectorAll('.skeleton .groups li')).toHaveLength(5);
      api.expectOne('/api/analyses/1').flush({
        ...anExplanation(),
        opening: anOpening(),
        mark: { status: 'seen', reason: null },
        sameJob: [],
      });
      await settle();
      expect(shapes()).toBe(0);
      expect(texts('[role=status]')).toEqual([]);
    });

    it('goes away with a failure', async () => {
      const { api, settle, shapes, texts } = await openPanel('/vacantes/1');
      api.expectOne('/api/analyses/1').flush('', DOWN);
      await settle();
      expect(shapes()).toBe(0);
      expect(texts('[role=alert]')).toHaveLength(1);
    });

    it('does not cover what the list already said', async () => {
      const { answerList, go, shapes, texts } = await openPanel('/vacantes');
      await answerList(
        [aJob(1, 90, abroad(['CL'], { acceptsBolivia: 'yes' })), aJob(2, 80)],
        { open: [aJob(3, null)] },
      );
      await go('/vacantes/1');
      expect(shapes()).toBeGreaterThan(0);
      expect(texts('[role=status]')).toEqual(['Leyendo el análisis…']);
      expect(texts('h1')).toEqual(['Vacante 1']);
      expect(texts('.from-bolivia .answer')).toEqual(['Sí, podés postular']);
      expect(texts('.skeleton app-score-ring')).toEqual(['Puntaje 90 de 100']);
      expect(texts('.skeleton .reason')).toEqual([
        'Usás casi todo lo que piden.',
      ]);
      await go('/vacantes/2');
      expect(texts('.from-bolivia')).toEqual([]);
      // The AI has not read this one, so there is no score on its way.
      await go('/vacantes/3');
      expect(shapes()).toBeGreaterThan(0);
      expect(texts('.skeleton .score')).toEqual([]);
    });
  });

  it('says that one is recent, or that its date is not known', async () => {
    const recent = await openAnalyzed({}, { postedAt: daysAgo(7) });
    expect(recent.texts('app-job-facts')[0]).toMatch(
      /Publicada hace 7 días, el \d+ \w+( \d+)? , Reciente , Sin fecha/,
    );
    recent.leave();
    TestBed.resetTestingModule();

    const firstSeenAt = '2025-12-26T15:00:00.000Z';
    const { texts } = await openAnalyzed({}, { postedAt: null, firstSeenAt });
    expect(texts('app-job-facts')[0]).toMatch(
      /Santa Cruz , No dice cuándo se publicó , La encontramos el 26 dic( 2025)? , Sin fecha/,
    );
  });

  it('says the oldest known date of the sites of the job', async () => {
    const older = await openAnalyzed(
      {},
      { postedAt: daysAgo(1) },
      { sameJob: [aTwin(8), aTwin(9, { postedAt: daysAgo(20) })] },
    );
    expect(older.texts('app-job-facts')[0]).toMatch(
      /Santa Cruz , Publicada hace 20 días, el \d+ \w+( \d+)? , Sin fecha/,
    );
    older.leave();
    TestBed.resetTestingModule();

    const { texts } = await openAnalyzed(
      {},
      { postedAt: null },
      { sameJob: [aTwin(9, { postedAt: daysAgo(2) })] },
    );
    expect(texts('app-job-facts')[0]).toMatch(
      /Santa Cruz , Publicada hace 2 días, el [^,]+ , Reciente , Sin fecha/,
    );
  });

  it('links to every site of the job, this one first', async () => {
    const url = 'https://otra.example/9';
    const { page, texts } = await openAnalyzed(
      {},
      {},
      { sameJob: [aTwin(9, { url })] },
    );
    const links = [...page.querySelectorAll('.actions a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://www.empleos.example/aviso/1',
      url,
    ]);
    expect(links.map((link) => link.classList.contains('primary'))).toEqual([
      true,
      false,
    ]);
    expect(texts('.actions a')).toEqual([
      'Ver el aviso en empleos.example (se abre en otra pestaña)',
      'Ver el aviso en otra.example (se abre en otra pestaña)',
    ]);
  });

  it('marks the brake and what goes over it', async () => {
    const { page, texts } = await openAnalyzed({
      score: 45,
      level: 'low',
      brakes: [
        { name: 'main-technology-missing', limit: 45 },
        { name: 'above-his-experience', limit: 60 },
      ],
    });
    expect(texts('.limit')).toEqual([
      'Tope 45: te falta la tecnología principal',
    ]);
    expect(texts('.note')).toEqual([
      'Lo que cumplís suma 90, pero este aviso tiene un tope y queda en 45.',
      'También: Tope 60: piden más experiencia de la que tenés',
    ]);
    // Both with their drawing.
    expect(page.querySelectorAll('.limit svg')).toHaveLength(1);
    expect(page.querySelectorAll('.note svg')).toHaveLength(1);
    expect(page.querySelectorAll('.fill i')).toHaveLength(4);
    expect(page.querySelectorAll('.fill i.over')).toHaveLength(3);
    expect(
      page.querySelector('[role=img]')?.getAttribute('aria-label'),
    ).toContain('Suma 90 de 100.');
  });

  it('says how it is done, and with which words it is not for him', async () => {
    const { texts } = await openAnalyzed(
      {
        score: 45,
        level: 'low',
        brakes: [{ name: 'not-from-here', limit: 45 }],
        workplace: {
          mode: 'remote',
          fromBolivia: 'no',
          evidence: 'must reside in <b>Mexico</b>',
        },
      },
      { location: 'LATAM', acceptedCities: [] },
    );
    expect(texts('app-job-facts')[0]).toContain('Latam, Remoto');
    expect(texts('.limit')).toEqual([
      'Tope 45: no se puede hacer desde Bolivia',
    ]);
    expect(texts('.note')).toEqual([
      'Lo que cumplís suma 90, pero este aviso tiene un tope y queda en 45.',
      'Sobre el lugar, el aviso dice: “must reside in &lt;b&gt;Mexico&lt;/b&gt;”.',
    ]);
  });

  describe('the place of a job of another country', () => {
    const GET_ON_BOARD = {
      ...abroad(['CL']),
      url: 'https://www.getonbrd.com/jobs/1',
    };
    const NOT_FROM_HERE = {
      brakes: [{ name: 'not-from-here', limit: 45 }],
      score: 45,
      level: 'low' as const,
    };
    const asRemote = (said: string, evidence = '') => ({
      workplace: { mode: 'remote', fromBolivia: said, evidence },
    });

    it('says yes with the words of the posting', async () => {
      const { page, texts } = await openAnalyzed(
        asRemote('yes', 'Podés vivir en <b>cualquier</b> país'),
        GET_ON_BOARD,
      );
      expect(texts('app-job-facts')[0]).toContain('Chile , Remoto');
      expect(texts('.from-bolivia')).toEqual([
        '¿Aceptan a alguien de Bolivia? Sí, lo dice el aviso ' +
          '“Podés vivir en &lt;b&gt;cualquier&lt;/b&gt; país” ' +
          'Del aviso en getonbrd.com',
      ]);
      expect(page.querySelector('.from-bolivia')?.classList).toContain('yes');
      // With the name of the site, as its terms ask.
      expect(page.querySelector('.actions a')?.textContent).toContain(
        'getonbrd.com',
      );
    });

    it('believes the site and not the no of the AI', async () => {
      const { page, texts } = await openAnalyzed(
        { ...asRemote('no', 'Residencia en Chile'), ...NOT_FROM_HERE },
        { ...GET_ON_BOARD, acceptsBolivia: 'yes' },
      );
      expect(texts('.from-bolivia')).toEqual([
        '¿Aceptan a alguien de Bolivia? Sí, podés postular ' +
          'Lo dice Get on Board.',
      ]);
      // Neither its words, nor its reason for a limit.
      expect(page.textContent).not.toContain('Residencia en Chile');
      expect(texts('.limit')).toEqual(['Tope 45']);
    });

    it('says to ask when it is not clear', async () => {
      const { page, texts } = await openAnalyzed(
        asRemote('unknown'),
        GET_ON_BOARD,
      );
      expect(texts('.from-bolivia .answer')).toEqual([
        'El aviso no lo aclara: preguntalo antes de postular',
      ]);
      expect(page.querySelector('blockquote')).toBeNull();
    });

    it('says no with its limit, and the words only once', async () => {
      const { page, texts } = await openAnalyzed(
        { ...asRemote('no', 'Residencia en Chile'), ...NOT_FROM_HERE },
        GET_ON_BOARD,
      );
      expect(texts('.from-bolivia')).toEqual([
        '¿Aceptan a alguien de Bolivia? No, piden vivir en Chile ' +
          '“Residencia en Chile” Del aviso en getonbrd.com ' +
          'Por eso el puntaje tiene un tope de 45 puntos.',
      ]);
      expect(texts('.limit')).toEqual([
        'Tope 45: no se puede hacer desde Bolivia',
      ]);
      expect(page.textContent.match(/Residencia en Chile/g)).toHaveLength(1);
    });

    it('says no to an office abroad, whatever the score is', async () => {
      const { texts } = await openAnalyzed(
        {
          score: 30,
          level: 'low',
          brakes: [],
          workplace: {
            mode: 'on-site',
            fromBolivia: 'unknown',
            evidence: 'Presencial en Santiago',
          },
        },
        { ...GET_ON_BOARD, acceptsBolivia: 'yes' },
      );
      expect(texts('.from-bolivia .answer')).toEqual([
        'No, pide ir a la oficina en Santiago',
      ]);
    });

    it('is not asked for one of Bolivia', async () => {
      const { page } = await openAnalyzed(asRemote('yes', 'Remoto'));
      expect(page.querySelector('.from-bolivia')).toBeNull();
    });
  });

  it('says that the analysis is ours, for every job', async () => {
    const { page, texts } = await openAnalyzed();
    expect(texts('.ours')).toEqual([
      'Análisis de Job Radar Lo hacemos con tu perfil. No es parte del aviso.',
    ]);
    const analysis = page.querySelector('[aria-labelledby=analisis]');
    expect(document.getElementById('analisis')?.textContent).toBe(
      'Análisis de Job Radar',
    );
    // All of it is inside, and the posting is not.
    expect(analysis?.querySelector('.score')).not.toBeNull();
    expect(analysis?.querySelector('.columns')).not.toBeNull();
    expect(analysis?.querySelector('.actions')).toBeNull();
  });

  it('is the same as always without the reading of the place', async () => {
    const { texts } = await openAnalyzed({ workplace: undefined });
    expect(texts('app-job-facts')[0]).toContain('Santa Cruz , Publicada');
    expect(texts('.note')).toEqual([]);
  });

  it('does not break with a brake that it does not know', async () => {
    const { texts } = await openAnalyzed({
      score: 45,
      brakes: [{ name: 'something-new', limit: 45 }],
    });
    expect(texts('.limit')).toEqual(['Tope 45']);
  });

  it('says each part of the score in words', async () => {
    const { texts } = await openAnalyzed({
      groups: [
        { name: 'technologies', points: 45, maximum: 45 },
        { name: 'role', points: 15, maximum: 15 },
        { name: 'desirable', points: 7, maximum: 10 },
        { name: 'conditions', points: 5, maximum: 5 },
      ],
    });
    expect(texts('.groups li')).toEqual([
      'Tecnologías obligatorias Las que el aviso exige sí o sí ' +
        'Cumplís todo 60 de 60 puntos',
      'Tipo de puesto Si es de backend o full stack ' +
        'Cumplís todo 20 de 20 puntos',
      'Deseables Lo que suma, pero no exigen ' +
        'Cumplís la mayoría 9 de 13 puntos',
      'Condiciones Título, idiomas y otros requisitos ' +
        'Cumplís todo 7 de 7 puntos',
    ]);
    expect(texts('.note')).toEqual([
      'Este aviso no dice cuántos años piden, así que esos puntos se ' +
        'repartieron entre los demás.',
    ]);
  });

  it('makes the technologies stand out in the texts of the AI', async () => {
    const { page, texts } = await openAnalyzed({
      reason: 'Sabés React y Quarkus. <b>Te falta</b> Go.',
      warnings: ['Las guardias son de Docker.'],
      requirements: [
        { ...requirement, text: 'Quarkus o Micronaut' },
        {
          ...requirement,
          text: 'Liderazgo',
          kind: 'other',
          evidence: 'Liderazgo de un equipo con Java',
        },
      ],
    });
    expect(texts('.reason strong')).toEqual(['React', 'Quarkus', 'Go']);
    // The text is only text.
    expect(page.querySelector('.reason')?.textContent.trim()).toBe(
      'Sabés React y Quarkus. <b>Te falta</b> Go.',
    );
    expect(texts('.lines strong')).toEqual(['Docker']);
    expect(texts('.evidence')[1]).toBe('Liderazgo de un equipo con Java');
    expect(texts('.evidence strong')).toEqual(['Java', 'Java']);
  });

  it('marks the score of the job in the help', async () => {
    const { click, texts } = await openAnalyzed({ score: 60, level: 'try' });
    await click('.ring');
    expect(texts('.marked-score')).toEqual(['Este aviso: 60']);
    expect(texts('.zones .here h4')).toEqual(['Podés intentar']);
  });

  it.each(['.ring', '.head .help-button'])(
    'explains the score from %s',
    async (selector) => {
      const { click, find } = await openAnalyzed();
      expect(find('dialog').hasAttribute('open')).toBe(false);
      await click(selector);
      expect(
        find('dialog', 'Qué significa el puntaje').hasAttribute('open'),
      ).toBe(true);
    },
  );

  it('explains the score, with what is missing first', async () => {
    const { texts } = await openAnalyzed({
      requirements: [
        requirement,
        { ...requirement, text: 'Go', status: 'missing', evidence: '' },
      ],
      warnings: ['Es presencial.'],
      cvHighlights: ['Java'],
      bestCase: 'tienda-inventada',
      bestCaseUrl: 'https://portafolio.example/tienda',
    });
    expect(texts('.requirements li')).toEqual([
      'Go Te falta',
      'Java Java en Tienda Inventada Cumplís',
    ]);
    expect(texts('h2')).toEqual([
      'Cómo se llega a 90',
      'Qué piden y qué tenés',
      'Antes de postular',
      'Poné primero en el CV',
      'Proyecto para compartir',
    ]);
    expect(texts('.case')[0]).toContain('Tienda Inventada');
  });

  it('hides what is empty, such as the reason', async () => {
    const { page, texts } = await openAnalyzed({ reason: '', groups: [] });
    expect(texts('h2')).toEqual([]);
    expect(page.querySelector('.reason')).toBeNull();
    expect(page.querySelector('app-score-bar')).toBeNull();
    expect(page.querySelector('.notice')).toBeNull();
  });

  it('says when the analysis is from before a change', async () => {
    const { texts } = await openAnalyzed({ isProfileOutdated: true });
    expect(texts('.notice')).toEqual([
      'Este análisis es de antes de un cambio en tu perfil. ' +
        'La IA va a leer la vacante de nuevo.',
    ]);
  });

  it('shows an opening that the AI has not read', async () => {
    const { api, page, settle, texts } = await openPanel('/vacantes/1');
    api.expectOne('/api/analyses/1').flush({}, NOT_FOUND);
    api.expectOne('/api/openings/1').flush({
      ...anOpening(),
      mark: { status: 'seen', reason: null },
      sameJob: [],
      description: 'Texto inventado.',
    });
    await settle();
    expect(texts('h1')).toEqual(['Desarrollador Backend']);
    expect(texts('header .tag')).toEqual(['Sin analizar']);
    expect(texts('h2')[0]).toBe('La IA todavía no la leyó');
    expect(texts('.ours')).toEqual([]);
    expect(texts('.description p')).toEqual(['Texto inventado.']);
    expect(page.querySelector('app-score-ring')).toBeNull();
    expect(texts('.actions a')).toHaveLength(1);
  });

  it('says when no opening has that id', async () => {
    const { api, page, settle, texts } = await openPanel('/vacantes/999');
    api.expectOne('/api/analyses/999').flush({}, NOT_FOUND);
    api.expectOne('/api/openings/999').flush({}, NOT_FOUND);
    await settle();
    expect(texts('h1')).toEqual(['No encontramos esa vacante']);
    expect(page.querySelector('.back')?.getAttribute('href')).toBe('/vacantes');
    expect(page.querySelector('.actions')).toBeNull();
  });

  it('does not ask the API for an id that is not a number', async () => {
    const { api, texts } = await openPanel('/vacantes/hola');
    api.verify();
    expect(texts('h1')).toEqual(['No encontramos esa vacante']);
  });

  it('says when the API is down, and tries again', async () => {
    const { api, click, settle, texts } = await openPanel('/vacantes/1');
    api.expectOne('/api/analyses/1').flush('', DOWN);
    await settle();
    expect(texts('[role=alert]')).toEqual([
      'No pudimos leer las vacantes. Fijate que la API esté corriendo.',
    ]);
    await click('app-load-error button');
    const { mark, sameJob, opening } = aJob(1, 90, {}, { status: 'seen' });
    api
      .expectOne('/api/analyses/1')
      .flush({ ...anExplanation(), opening, mark, sameJob });
    await settle();
    expect(texts('h1')).toEqual(['Vacante 1']);
  });

  describe('marks', () => {
    const status = (
      mark: Job['mark']['status'],
      reason: string | null = null,
    ) => ({
      mark: { status: mark, reason },
    });
    const toast = () => TestBed.inject(Toaster).toast();

    it('turns a new one into seen, quietly and once', async () => {
      const { markRequest } = await openAnalyzed({}, {}, status('new'));
      const { request } = markRequest(1);
      expect(request.body).toEqual({ status: 'seen', reason: null });
      expect(request.headers.get('X-Job-Radar')).toBe('panel');
      expect(toast()).toBeNull();
    });

    it('does not try again to see it when that fails', async () => {
      const { api, markRequest, settle } = await openAnalyzed(
        {},
        {},
        status('new'),
      );
      markRequest(1).flush('', DOWN);
      await settle();
      api.expectNone('/api/openings/1/mark');
      expect(toast()).toBeNull();
    });

    it('leaves the others as they are', async () => {
      const { api } = await openAnalyzed({}, {}, status('interested'));
      api.expectNone('/api/openings/1/mark');
    });

    it('says that he applied, keeps the focus and lets him decide again', async () => {
      const { click, find, markRequest, settle, texts } = await openAnalyzed();
      await click('.actions button', 'Ya me postulé');
      expect(texts('.decision')).toEqual(['Postulada']);
      expect(toast()?.text).toBe('Quedó como postulada. ¡Suerte!');
      expect(document.activeElement).toBe(
        find('.actions button', 'Volver a decidir'),
      );
      markRequest(1).flush({ status: 'applied', reason: null });
      await settle();

      await click('.actions button', 'Volver a decidir');
      expect(markRequest(1).request.body).toEqual({
        status: 'seen',
        reason: null,
      });
      expect(texts('.actions button').slice(0, 3)).toEqual([
        'Ya me postulé',
        'Me interesa',
        'Descartar',
      ]);
    });

    it('shows why it was discarded', async () => {
      const { texts } = await openAnalyzed(
        {},
        {},
        status('discarded', 'No es mi stack'),
      );
      expect(texts('.decision')).toEqual(['Descartada: no es mi stack']);
    });
  });
});
