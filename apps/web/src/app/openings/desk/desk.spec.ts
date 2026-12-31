import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  abroad,
  aJob,
  aTwin,
  aMatch,
  anExplanation,
  daysAgo,
  forLatam,
} from '../../../testing/openings';
import { aPage, DOWN, openPanel } from '../../../testing/panel';
import { aRun, aSource } from '../../../testing/sources';
import { Toaster } from '../../core/toaster';
import { Profile } from '../../profile/profile';

const NEXT_READ = aSource({
  lastRun: null,
  nextRunAt: '2020-01-01T00:00:00.000Z',
});
const NEXT_TEXT = 'El radar vuelve a buscar en unos minutos.';
/** The day after tomorrow. */
const soon = () => ({
  closesAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
});
const toastText = () => TestBed.inject(Toaster).toast()?.text;

/** What the list of places offers, group by group. */
const offered = (page: Element) =>
  [...page.querySelectorAll('#donde option')].map((option) =>
    option.textContent?.replace(/\s+/g, ' ').trim(),
  );

describe('Desk', () => {
  it('greets by name and says how many fit', async () => {
    const { api, answerList, find, settle, texts } =
      await openPanel('/vacantes');
    expect(texts('h1')).toEqual(['Hola.']);
    TestBed.inject(Profile).refresh();
    TestBed.tick();
    api.expectOne('/api/profile').flush({ displayName: 'Ana' });
    await settle();
    await answerList([aJob(1, 90), aJob(2, 80), aJob(3, 60)]);
    // As a screen reader or a copy has it: apart, and not "Ana.Tenés".
    expect(find('h1').textContent.replace(/\s+/g, ' ').trim()).toBe(
      'Hola, Ana. Tenés 2 vacantes para aplicar ya',
    );
    expect(texts('.meaning')).toEqual([
      'Suman 75 puntos o más. Son las que mejor encajan con tu perfil. ' +
        'Ver cuáles son',
    ]);
  });

  it('says when the sites were read and when they will be', async () => {
    const { answerSources, page, texts } = await openPanel('/vacantes');
    await answerSources([
      aSource({
        lastRun: aRun({ finishedAt: '2020-01-01T15:00:00.000Z' }),
        nextRunAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
      }),
    ]);
    expect(texts('.last-read')).toEqual(['Última búsqueda: 1 ene 2020']);
    expect(page.querySelector('app-next-read')?.textContent).toMatch(
      /El radar vuelve a buscar (hoy|mañana) a las \d+:\d\d\s+en 3 h/,
    );
  });

  it('goes from the greeting to its group, whatever the filters', async () => {
    const { answerList, click, find, url } = await openPanel(
      '/vacantes?q=nada&ver=postuladas',
    );
    HTMLElement.prototype.scrollIntoView = () => {};
    await answerList([aJob(1, 90)]);
    await click('.meaning a');
    expect(url()).toBe('/vacantes');
    expect(document.activeElement).toBe(find('#grupo-apply'));
  });

  it('says how many are of other countries, and goes to them', async () => {
    const { answerList, click, find, page, texts, url } = await openPanel(
      '/vacantes?q=nada&ver=postuladas',
    );
    HTMLElement.prototype.scrollIntoView = () => {};
    await answerList([
      aJob(1, 90),
      aJob(2, 80, abroad(['CL'])),
      aJob(3, 80, forLatam('PE')),
    ]);
    expect(find('.meaning').textContent.replace(/\s+/g, ' ').trim()).toBe(
      'Suman 75 puntos o más: 1 es de Bolivia y 2 son remotas de otros países.',
    );
    expect(page.querySelector('.meaning a')?.getAttribute('href')).toBe(
      'vacantes?pais=bo#todas',
    );
    await click('.meaning a', 'otros países');
    expect(url()).toBe('/vacantes?pais=otros');
    expect(texts('h4')).toEqual(['Vacante 2', 'Vacante 3']);
    expect(document.activeElement).toBe(find('#todas'));
  });

  it('explains the score', async () => {
    const { answerList, click, texts } = await openPanel('/vacantes');
    await answerList([aJob(1, 90)]);
    expect(texts('dialog h2')).toEqual([]);
    await click('.all-head .help-button');
    expect(texts('dialog h2')).toEqual(['Qué significa el puntaje']);
    expect(texts('dialog .zones li')).toEqual([
      '0 a 49 Sin aviso Te falta algo importante de lo que piden. ' +
        'No te avisa. No está en la lista, salvo que la hayas marcado.',
      '50 a 74 Podés intentar Cumplís una parte. ' +
        'Mirá qué te falta antes de postular. ' +
        'Te avisa por Telegram. Está en la lista con ese nombre.',
      '75 a 100 Aplicá ya Cumplís lo principal. Vale la pena postular. ' +
        'Te avisa por Telegram. Está en la lista con ese nombre.',
    ]);
    // It is not about a job, so nothing is marked.
    expect(texts('dialog .marked-score')).toEqual([]);
    expect(texts('dialog .parts b')).toEqual([
      '45 de 45',
      '15 de 25',
      '15 de 15',
      '5 de 10',
      '5 de 5',
    ]);
    expect(texts('dialog .steps > li')[1]).toContain('Dan 85 puntos.');
    expect(texts('dialog .steps > li')[2]).toContain(
      'no pasa de 60: queda en “Podés intentar”.',
    );
    expect(texts('dialog .weights b')).toEqual(['45', '25', '15', '10', '5']);
    expect(texts('dialog .brakes .limit')).toEqual([
      '45',
      '45',
      '45',
      '60',
      '70',
    ]);
    expect(texts('dialog .brakes p')[0]).toMatch(
      /^Si te falta la tecnología principal ?, no pasa de 45, porque sin ella/,
    );
    await click('dialog[open] button', 'Entendido');
    expect(texts('dialog h2')).toEqual([]);
  });

  it('highlights a job, and the others that close soon', async () => {
    const { answerList, page, texts } = await openPanel(
      '/vacantes?lugar=santa-cruz',
    );
    await answerList(
      [
        aJob(1, 95),
        aJob(2, 60, soon()),
        aJob(3, 55, soon()),
        aJob(4, 45, soon(), { status: 'interested' }),
      ],
      { open: [aJob(5, null, soon())] },
    );
    expect(texts('app-featured-job h2')).toEqual(['Vacante 2']);
    expect(texts('app-featured-job .tag')).toEqual(['Cierra en 2 días']);
    expect(page.querySelector('#destacada')?.getAttribute('href')).toBe(
      '/vacantes/2?lugar=santa-cruz',
    );
    // Neither the low one nor the one without a score.
    expect(texts('.side h3')).toEqual(['Vacante 3']);
    expect(texts('.side li .tag')).toEqual(['Cierra: 2 días']);
    // The closing has a place of its own.
    expect(texts('.side li app-job-facts')[0]).toBe(
      'Empresa Inventada , Santa Cruz',
    );
    expect(page.querySelector('[role=img]')?.getAttribute('aria-label')).toBe(
      'Radar con 4 vacantes: cuanto más cerca del centro, mejor encaja con tu CV',
    );
  });

  it('says the age of the featured one, also when it closes soon', async () => {
    const facts = 'app-featured-job app-job-facts';
    const { answerList, click, texts } = await openPanel('/vacantes');
    await answerList([
      aJob(1, 90, { ...soon(), postedAt: daysAgo(1) }),
      aJob(2, 80, { postedAt: null }),
    ]);
    // What closes soon is in the only tag of the card.
    expect(texts('app-featured-job .tag')).toEqual(['Cierra en 2 días']);
    expect(texts(facts)).toEqual([
      'Empresa Inventada , Santa Cruz , Publicada ayer , Reciente',
    ]);
    await click('app-featured-job button', 'Descartar');
    await click('dialog button', 'Descartar');
    expect(texts(facts)).toEqual([
      'Empresa Inventada , Santa Cruz , No dice cuándo se publicó , ' +
        'Sin fecha de cierre',
    ]);
  });

  it('says the oldest known date of the sites of a job, and keeps the order', async () => {
    const { answerList, texts } = await openPanel('/vacantes');
    await answerList([
      aJob(1, 90, { postedAt: daysAgo(3) }),
      aJob(
        2,
        90,
        { postedAt: daysAgo(1) },
        { sameJob: [aTwin(8, { postedAt: daysAgo(40) }), aTwin(9)] },
      ),
      aJob(
        3,
        90,
        { postedAt: null, firstSeenAt: daysAgo(5) },
        { sameJob: [aTwin(7, { postedAt: daysAgo(6) })] },
      ),
    ]);
    // By the posting that the list has, as in the API.
    expect(texts('.rows .about app-job-facts')).toEqual([
      'Empresa Inventada , Santa Cruz , Publicada hace 1 mes',
      'Empresa Inventada , Santa Cruz , Publicada hace 3 días , Reciente',
      'Empresa Inventada , Santa Cruz , Publicada hace 6 días , Reciente',
    ]);
    expect(texts('app-featured-job app-job-facts')).toEqual([
      'Empresa Inventada , Santa Cruz , Publicada hace 1 mes , ' +
        'Sin fecha de cierre',
    ]);
  });

  it('says what limits the job to look at first', async () => {
    const { answerList, texts } = await openPanel('/vacantes');
    const brakes = [{ name: 'above-his-experience', limit: 60 }];
    await answerList([
      aJob(1, 60, {}, { match: aMatch({ score: 60, level: 'try', brakes }) }),
    ]);
    expect(texts('app-featured-job app-job-limits')).toEqual([
      'Limitante: Piden más experiencia de la que tenés',
    ]);
  });

  it('shows the groups with their rows', async () => {
    const { answerList, page, texts } = await openPanel('/vacantes');
    await answerList(
      [
        aJob(
          1,
          45,
          { postedAt: daysAgo(8) },
          {
            status: 'interested',
            match: aMatch({
              score: 45,
              brakes: [{ name: 'main-technology-missing', limit: 45 }],
            }),
          },
        ),
        aJob(2, 90, {
          title: 'DESARROLLADOR .NET',
          location: 'COCHABAMBA',
          acceptedCities: ['Cochabamba'],
          remote: true,
          postedAt: daysAgo(2),
        }),
        aJob(
          3,
          60,
          { postedAt: null },
          {
            match: aMatch({
              score: 60,
              level: 'try',
              brakes: [{ name: 'above-his-experience', limit: 60 }],
            }),
          },
        ),
      ],
      // The API gives the analyzed ones here too.
      {
        open: [
          aJob(1, null),
          aJob(4, null, { postedAt: daysAgo(400) }),
          aJob(5, null, { acceptedPlace: false }),
        ],
      },
    );
    expect(texts('.heading h3')).toEqual([
      'Aplicá ya',
      'Podés intentar',
      'Sin analizar',
      'Guardadas sin avisarte',
    ]);
    expect(texts('.rows > li')).toEqual([
      'Puntaje 90 de 100 Desarrollador .NET ' +
        'Empresa Inventada , Cochabamba, Remoto , ' +
        'Publicada hace 2 días , Reciente Sin fecha de cierre Sin ver',
      'Puntaje 60 de 100 Vacante 3 Empresa Inventada , Santa Cruz , ' +
        'No dice cuándo se publicó ' +
        'Limitante: Piden más experiencia de la que tenés ' +
        'Sin fecha de cierre Sin ver',
      'Sin puntaje … Vacante 4 Empresa Inventada , Santa Cruz , ' +
        'Publicada hace más de 1 año La IA la lee en unos minutos ' +
        'Sin fecha de cierre Sin ver',
      'Puntaje 45 de 100 Vacante 1 Empresa Inventada , Santa Cruz , ' +
        'Publicada hace 8 días Limitante: Te falta la tecnología principal ' +
        'Sin fecha de cierre Me interesa',
    ]);
    // With its drawing, and not only for a low one.
    expect(page.querySelectorAll('.rows app-job-limits svg')).toHaveLength(2);
  });

  it('says the country of each job in every place', async () => {
    const facts = 'app-featured-job app-job-facts';
    const { answerList, page, texts } = await openPanel('/vacantes');
    await answerList([
      aJob(1, 90, abroad(['CL'], soon())),
      aJob(2, 80, abroad(['CL', 'PE'], { ...soon(), region: 'latam' })),
      aJob(3, 70, forLatam('MX')),
      aJob(4, 60),
    ]);
    expect(texts(facts)[0]).toContain('Empresa Inventada , Chile , Remoto ,');
    expect(texts('.side li app-job-facts')).toEqual([
      'Empresa Inventada , Chile y Perú , Remoto',
    ]);
    expect(
      [...page.querySelectorAll('.rows .about app-job-facts')].map((one) =>
        one
          .querySelector('.remote, .place')
          ?.textContent.replace(/\s+/g, ' ')
          .trim(),
      ),
    ).toEqual([
      'Chile, Remoto,',
      'Chile y Perú, Remoto,',
      'Remoto LATAM,',
      'Santa Cruz,',
    ]);
    // The country stands out, and a city of Bolivia does not.
    expect(texts('.rows .abroad')).toEqual(['Chile', 'Chile y Perú', 'LATAM']);
  });

  it('does not show what is of no use, and says how many', async () => {
    const { answerList, page, texts } = await openPanel('/vacantes?ver=todas');
    const seen = { status: 'seen' } as const;
    await answerList([
      aJob(1, 90),
      aJob(2, 34),
      aJob(3, 10, forLatam('CL'), seen),
      aJob(4, 10, {}, { status: 'applied' }),
    ]);
    expect(texts('.rows h4')).toEqual(['Vacante 1', 'Vacante 4']);
    expect(offered(page)).not.toContain('Chile, 1 vacante');
    expect(texts('.not-shown')).toEqual([
      'No te mostramos 2 vacantes: tienen menos de 50 puntos o no las podés hacer desde Bolivia.',
    ]);
  });

  it('keeps a closed one that was decided, also without analysis', async () => {
    const closed = { status: 'closed' } as const;
    const { answerList, texts } = await openPanel('/vacantes?ver=postuladas');
    await answerList(
      [aJob(1, 90, closed), aJob(2, 90, closed, { status: 'applied' })],
      { decided: [aJob(3, null, closed, { status: 'applied' })] },
    );
    expect(texts('h4')).toEqual(['Vacante 2', 'Vacante 3']);
    expect(texts('.state')).toEqual(['Cerrada Postulada', 'Cerrada Postulada']);
    expect(texts('.pills button')).toEqual([
      'Por decidir 0',
      'Me interesan 0',
      'Postuladas 2',
      'Descartadas 0',
      'Todas 3',
    ]);
  });

  describe('filters', () => {
    const inCochabamba = {
      location: 'Quillacollo',
      acceptedCities: ['Cochabamba'],
    };
    const jobs = [
      aJob(1, 90),
      aJob(2, 80, { ...inCochabamba, title: 'Programación web' }),
      aJob(3, 70, inCochabamba, { status: 'discarded' }),
    ];

    it('come from the URL, and its links keep them', async () => {
      const { answerList, page, texts } = await openPanel(
        '/vacantes?q=PROGRAMACION&lugar=cochabamba&ver=todas',
      );
      await answerList(jobs);
      expect(texts('h4')).toEqual(['Programación web']);
      expect(page.querySelector('.rows a')?.getAttribute('href')).toBe(
        '/vacantes/2?q=PROGRAMACION&lugar=cochabamba&ver=todas',
      );
      expect(page.querySelector('select')?.value).toBe('bo/cochabamba');
      expect(page.querySelector<HTMLInputElement>('[type=search]')?.value).toBe(
        'PROGRAMACION',
      );
      expect(texts('[aria-pressed=true]')).toContain('Todas 1');
    });

    it('go to the URL when they are chosen', async () => {
      const { answerList, click, page, settle, texts, url } =
        await openPanel('/vacantes');
      await answerList(jobs);
      const place = page.querySelector('select')!;
      place.value = 'bo/cochabamba';
      place.dispatchEvent(new Event('change'));
      await settle();
      expect(url()).toBe('/vacantes?pais=bo&lugar=cochabamba');
      expect(texts('h4')).toEqual(['Programación web']);

      await click('.pills button', 'Descartadas');
      expect(url()).toBe('/vacantes?pais=bo&lugar=cochabamba&ver=descartadas');
      expect(texts('h4')).toEqual(['Vacante 3']);

      await click('.pills button', 'Por decidir');
      expect(url()).toBe('/vacantes?pais=bo&lugar=cochabamba');
    });

    it('follow what is written', async () => {
      const { answerList, page, settle, texts, url } =
        await openPanel('/vacantes');
      await answerList(jobs);
      const search = page.querySelector<HTMLInputElement>('[type=search]')!;
      for (const value of ['w', 'we', 'web']) {
        search.value = value;
        search.dispatchEvent(new Event('input'));
      }
      await settle();
      expect(url()).toBe('/vacantes?q=web');
      expect(search.value).toBe('web');
      expect(texts('h4')).toEqual(['Programación web']);
    });

    it('can be removed when nothing passes them', async () => {
      const { answerList, click, texts, url } = await openPanel(
        '/vacantes?q=nada&lugar=remoto',
      );
      await answerList(jobs);
      expect(texts('.empty h3')).toEqual([
        'No hay vacantes con «nada» para hacer remoto por decidir',
      ]);
      // The part of today does not depend on them.
      expect(texts('app-featured-job h2')).toEqual(['Vacante 1']);

      await click('.empty button');
      expect(url()).toBe('/vacantes');
      expect(texts('h4')).toEqual(['Vacante 1', 'Programación web']);
    });
  });

  describe('the place', () => {
    const jobs = [
      aJob(1, 90),
      aJob(2, 80, abroad(['CL'])),
      aJob(3, 70, forLatam('CL')),
      aJob(4, 60, abroad(['PE']), { status: 'applied' }),
    ];
    const choose = (page: Element, value: string) => {
      const select = page.querySelector('select')!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };

    it('is one question, with how many he will see', async () => {
      const { answerList, page, settle, texts, url } =
        await openPanel('/vacantes');
      await answerList(jobs);
      expect(texts('label[for=donde]')).toEqual(['¿Dónde?']);
      expect(texts('#donde button')).toEqual(['Cualquier lugar']);
      expect(
        [...page.querySelectorAll('#donde optgroup')].map((one) =>
          one.getAttribute('label'),
        ),
      ).toEqual(['Bolivia', 'Otros países, remoto']);
      expect(offered(page)).toEqual([
        'Cualquier lugar, 3 vacantes',
        'Todo lo remoto, 2 vacantes',
        'Toda Bolivia, 1 vacante',
        'Santa Cruz, 1 vacante',
        'Todos estos países, 2 vacantes',
        'Chile, 2 vacantes',
        'Perú, 0 vacantes',
        'Remoto LATAM, 1 vacante',
      ]);

      choose(page, 'cl/');
      await settle();
      expect(url()).toBe('/vacantes?pais=cl');
      expect(texts('h4')).toEqual(['Vacante 2', 'Vacante 3']);
      expect(texts('#donde button')).toEqual(['Chile, remoto']);
      choose(page, '/remoto');
      await settle();
      expect(url()).toBe('/vacantes?lugar=remoto');
      choose(page, '/');
      await settle();
      expect(url()).toBe('/vacantes');
    });

    it('is as before when no job is of another country', async () => {
      const { answerList, page, texts } = await openPanel('/vacantes');
      await answerList([aJob(1, 90)]);
      expect(offered(page)).toEqual([
        'Cualquier lugar, 1 vacante',
        'Toda Bolivia, 1 vacante',
        'Santa Cruz, 1 vacante',
      ]);
      expect(texts('.meaning')[0]).toContain('Ver cuál es');
    });

    it('keeps the country when the city is of another one, and says it', async () => {
      const { answerList, click, find, page, settle, texts, url } =
        await openPanel('/vacantes?pais=CL&lugar=santa-cruz&q=vacante');
      await settle();
      expect(url()).toBe('/vacantes?pais=cl&q=vacante');
      await answerList(jobs);
      const text =
        'Santa Cruz es de Bolivia, así que te mostramos lo de Chile.';
      expect(texts('.changed span')).toEqual([text]);
      expect(texts('.all > [role=status]')).toEqual([
        `${text} 2 vacantes en la lista`,
      ]);
      expect(texts('h4')).toEqual(['Vacante 2', 'Vacante 3']);

      // It stays while he looks for something there.
      await click('.pills button', 'Todas');
      expect(texts('.changed')).toHaveLength(1);

      await click('.changed button', 'Ver Santa Cruz');
      expect(url()).toBe(
        '/vacantes?pais=bo&q=vacante&ver=todas&lugar=santa-cruz',
      );
      expect(texts('h4')).toEqual(['Vacante 1']);
      expect(texts('.changed')).toEqual([]);
      expect(document.activeElement).toBe(find('#todas'));

      choose(page, 'cl/');
      await settle();
      expect(texts('.changed')).toEqual([]);
    });

    it('has a way out of an empty list', async () => {
      const { answerList, click, find, texts, url } =
        await openPanel('/vacantes?pais=pe');
      await answerList(jobs);
      expect(texts('.empty')).toEqual([
        'No hay vacantes de Perú por decidir ' +
          'Las que hay ya las marcaste o cerraron. ' +
          'Ver la única de Perú Ver las 3 por decidir',
      ]);
      await click('.empty button', 'Ver la única de Perú');
      expect(url()).toBe('/vacantes?pais=pe&ver=todas');
      expect(texts('h4')).toEqual(['Vacante 4']);
      expect(document.activeElement).toBe(find('#todas'));
    });
  });

  describe('empty', () => {
    it('does not deny the words that a job of another view has', async () => {
      const { answerList, texts } = await openPanel(
        '/vacantes?q=oracle&pais=cl',
      );
      await answerList([
        aJob(1, 90, abroad(['CL'])),
        aJob(
          2,
          80,
          { ...abroad(['PE']), title: 'Programador Oracle' },
          { status: 'applied' },
        ),
      ]);
      expect(texts('.empty')).toEqual([
        'No hay vacantes con «oracle» de Chile por decidir ' +
          'Esas palabras están en otros lugares. ' +
          'Ver la única de Chile por decidir Ver la única con «oracle»',
      ]);
    });

    it('is up to date when nothing is left to decide', async () => {
      const { answerList, answerSources, texts } = await openPanel('/vacantes');
      await answerSources([NEXT_READ]);
      await answerList([aJob(1, 90, {}, { status: 'applied' })]);
      expect(texts('h1')).toEqual(['Hola. Hoy no hay nada nuevo para aplicar']);
      expect(texts('.nothing')).toEqual([
        'No te queda ninguna por decidir ' +
          'Si aparece algo que encaje, lo vas a ver acá.',
      ]);
      expect(texts('.empty')).toEqual([
        `Estás al día No te queda ninguna por decidir. ${NEXT_TEXT} ` +
          'Ver la única',
      ]);
    });

    it('says that the ones left do not fit', async () => {
      const { answerList, texts } = await openPanel('/vacantes');
      await answerList([aJob(1, 45, {}, { status: 'interested' })]);
      expect(texts('.nothing h2')).toEqual([
        'Ninguna de las que quedan encaja con tu perfil',
      ]);
      expect(texts('h4')).toEqual(['Vacante 1']);
    });

    it('says why when none of the ones that there are is shown', async () => {
      const { answerList, texts } = await openPanel('/vacantes');
      await answerList([aJob(1, 45)]);
      expect(texts('.empty h3')).toEqual(['Ninguna encaja con vos por ahora']);
      expect(texts('.not-shown')).toEqual([
        'No te mostramos 1 vacante: tiene menos de 50 puntos o no la podés hacer desde Bolivia.',
      ]);
    });

    it('is different for a mark without jobs and for an empty catalogue', async () => {
      const marked = await openPanel('/vacantes?ver=postuladas');
      await marked.answerList([aJob(1, 90)]);
      expect(marked.texts('.empty h3')).toEqual(['Todavía no hay ninguna']);
    });

    it('says when there is no opening at all', async () => {
      const { answerList, texts } = await openPanel('/vacantes');
      await answerList([]);
      expect(texts('.empty h3')).toEqual(['Todavía no hay vacantes']);
      expect(texts('.empty a')).toEqual(['Ver las fuentes']);
    });
  });

  describe('marks', () => {
    it('changes the featured one at once, and undoes it', async () => {
      const { answerList, click, find, markRequest, settle, texts } =
        await openPanel('/vacantes');
      await answerList([aJob(1, 90), aJob(2, 80)]);
      await click('app-featured-job button', 'Me interesa');
      const button = find('app-featured-job button', 'Me interesa');
      expect(button.getAttribute('aria-pressed')).toBe('true');
      expect(texts('.pills button')).toContain('Me interesan 1');
      expect(texts('.rows .state')[0]).toBe('Sin fecha de cierre Me interesa');
      expect(document.activeElement).toBe(button);
      markRequest(1).flush({ status: 'interested', reason: null });
      await settle();

      TestBed.inject(Toaster).toast()?.action?.run();
      await settle();
      expect(button.getAttribute('aria-pressed')).toBe('false');
      expect(markRequest(1).request.body).toEqual({
        status: 'new',
        reason: null,
      });
    });

    it('discards with a reason, and goes to the next one', async () => {
      const { answerList, click, find, markRequest, texts } =
        await openPanel('/vacantes');
      await answerList([aJob(1, 90), aJob(2, 80)]);
      await click('app-featured-job button', 'Descartar');
      expect(find('dialog').hasAttribute('open')).toBe(true);
      await click('dialog input[value="No es mi stack"]');
      await click('dialog button', 'Descartar');
      expect(markRequest(1).request.body).toEqual({
        status: 'discarded',
        reason: 'No es mi stack',
      });
      expect(texts('app-featured-job h2')).toEqual(['Vacante 2']);
      expect(texts('h4')).toEqual(['Vacante 2']);
    });

    it('does nothing when the dialog is cancelled', async () => {
      const { answerList, api, click, texts } = await openPanel('/vacantes');
      await answerList([aJob(1, 90)]);
      await click('app-featured-job button', 'Descartar');
      await click('dialog button', 'Cancelar');
      api.expectNone('/api/openings/1/mark');
      expect(texts('h4')).toEqual(['Vacante 1']);
    });

    it('shows it in the two pages, whichever posting is open', async () => {
      const twin = (id: number, other: number) =>
        aJob(id, 90, {}, { sameJob: [aTwin(other)] });
      const { answerList, api, click, go, markRequest, settle, texts } =
        await openPanel('/vacantes');
      await answerList([twin(2, 1)]);
      await click('app-featured-job button', 'Me interesa');
      markRequest(2).flush({ status: 'interested', reason: null });
      await settle();

      // The other posting, read before that change was saved.
      await go('/vacantes/1');
      const { match, ...rest } = twin(1, 2);
      const mark = { status: 'interested', reason: null };
      api
        .expectOne('/api/analyses/1')
        .flush({ ...anExplanation(), ...match, ...rest, mark });
      await settle();
      const pressed = '.actions [aria-pressed=true]';
      expect(texts(pressed)).toEqual(['Me interesa']);
      await click('.actions button', 'Ya me postulé');
      markRequest(1).flush({ status: 'applied', reason: null });
      await settle();

      await go('/vacantes?ver=postuladas');
      // The list of before, while it is read again.
      expect(texts('.rows .state')).toEqual(['Sin fecha de cierre Postulada']);
      expect(texts('h4')).toEqual(['Vacante 2']);
    });

    it('goes back when the API fails', async () => {
      const { answerList, click, markRequest, settle, texts } =
        await openPanel('/vacantes');
      await answerList([aJob(1, 90), aJob(2, 80)]);
      await click('app-featured-job button', 'Descartar');
      await click('dialog button', 'Descartar');
      expect(texts('h4')).toEqual(['Vacante 2']);
      markRequest(1).flush('', DOWN);
      await settle();
      expect(texts('h4')).toEqual(['Vacante 1', 'Vacante 2']);
      expect(toastText()).toBe('No se pudo guardar. Probá de nuevo.');
    });
  });

  describe('while the jobs are on their way', () => {
    it('has their shape, and what is already known', async () => {
      const { answerList, answerSources, find, page, shapes, texts } =
        await openPanel('/vacantes?q=vacante&ver=todas');
      expect(shapes()).toBeGreaterThan(0);
      expect(texts('[role=status]')).toEqual(['Leyendo las vacantes…']);
      expect(texts('.all h2')).toEqual(['Todas tus vacantes']);
      // The bar says what he asked for, without numbers nor a way to use it.
      const bar = find('app-filter-bar');
      expect(bar.hasAttribute('inert')).toBe(true);
      expect(bar.querySelector('input')?.value).toBe('vacante');
      expect(texts('.pills button')).toEqual([
        'Por decidir',
        'Me interesan',
        'Postuladas',
        'Descartadas',
        'Todas',
      ]);
      expect(texts('.pills [aria-pressed=true]')).toEqual(['Todas']);

      await answerSources([aSource()]);
      await answerList([aJob(1, 90)]);
      expect(shapes()).toBe(0);
      expect(page.querySelector('.highlights')?.ariaHidden).not.toBe('true');
      expect(find('app-filter-bar')).toBe(bar);
      expect(bar.hasAttribute('inert')).toBe(false);
      expect(texts('.pills button')).toContain('Todas 1');
    });

    it('has none after a failure, and has it again with a new try', async () => {
      const { api, click, page, settle, shapes, texts } =
        await openPanel('/vacantes');
      for (const request of api.match(() => true)) {
        if (!request.cancelled) request.flush('', DOWN);
      }
      await settle();
      expect(shapes()).toBe(0);
      expect(page.querySelector('.highlights, .all')).toBeNull();
      expect(texts('[role=status]')).toEqual([]);
      await click('app-load-error button');
      expect(shapes()).toBeGreaterThan(0);
    });

    it('keeps the ones of before while it reads them again', async () => {
      const { answerList, answerSources, api, go, shapes, texts } =
        await openPanel('/vacantes');
      await answerSources([aSource()]);
      await answerList([aJob(1, 90)]);
      await go('/');
      await go('/vacantes');
      expect(api.match(() => true).length).toBeGreaterThan(0);
      expect(shapes()).toBe(0);
      expect(texts('h4')).toEqual(['Vacante 1']);
    });
  });

  it('says when the API is down, and tries again', async () => {
    const { answerList, api, click, settle, texts } =
      await openPanel('/vacantes');
    // The first failure cancels the others.
    api.match(() => true)[0]?.flush('', DOWN);
    await settle();
    expect(texts('[role=alert]')).toEqual([
      'No pudimos leer las vacantes. Fijate que la API esté corriendo.',
    ]);
    expect(texts('h1')).toEqual(['Hola.']);

    await click('app-load-error button');
    await answerList([aJob(1, 90)]);
    expect(texts('[role=alert]')).toEqual([]);
    expect(texts('h4')).toEqual(['Vacante 1']);
  });

  it('works when only the sources fail', async () => {
    const { answerList, api, settle, texts } = await openPanel('/vacantes');
    api.expectOne('/api/sources').flush('', DOWN);
    await settle();
    await answerList([aJob(1, 90)]);
    expect(texts('h4')).toEqual(['Vacante 1']);
    expect(texts('.last-read')).toEqual([]);
    expect(texts('[role=alert]')).toEqual([]);
  });

  it('reads every page, although one has fewer than it counts', async () => {
    const { api, settle, texts } = await openPanel('/vacantes');
    for (const request of api.match(({ url }) =>
      url.startsWith('/api/openings'),
    )) {
      request.flush(aPage([]));
    }
    const item = (id: number, score: number) => {
      const { match, ...rest } = aJob(id, score);
      return { ...match, ...rest };
    };
    api
      .expectOne('/api/analyses?status=all&limit=100&offset=0')
      .flush(aPage([item(1, 90)], { total: 101 }));
    api
      .expectOne('/api/analyses?status=all&limit=100&offset=100')
      .flush(aPage([item(2, 80)], { total: 101, offset: 100 }));
    await settle();
    expect(texts('h4')).toEqual(['Vacante 1', 'Vacante 2']);
  });
});
