import { Title } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anExplanation, anOpening } from '../../../testing/openings';
import { openPanel } from '../../../testing/panel';
import type { Explanation, Requirement } from '../domain/explanation';
import type { Opening } from '../domain/opening';

afterEach(() => vi.unstubAllGlobals());

const NOT_FOUND = { status: 404, statusText: 'Not Found' };

const requirement: Requirement = {
  text: 'Java',
  importance: 'required',
  status: 'met',
  evidence: 'Java en Tienda Inventada',
};

async function openAnalyzed(
  explanation: Partial<Explanation> = {},
  opening: Partial<Opening> = {},
) {
  const panel = await openPanel('/vacantes/1?lugar=remoto');
  panel.api.expectOne('/api/analyses/1').flush({
    ...anExplanation(explanation),
    opening: anOpening(opening),
  });
  await panel.settle();
  return panel;
}

describe('OpeningDetail', () => {
  it('shows the opening with its score, and goes back with the filters', async () => {
    const { page, texts } = await openAnalyzed(
      {},
      { title: 'DESARROLLADOR BACKEND' },
    );
    expect(texts('h1')).toEqual(['Desarrollador Backend']);
    expect(texts('.score')).toEqual(['Puntaje 90 Aplicá ya']);
    expect(texts('.company')).toEqual(['Empresa Inventada, Santa Cruz']);
    expect(page.querySelector('.back')?.getAttribute('href')).toBe(
      '/vacantes?lugar=remoto',
    );
    expect(TestBed.inject(Title).getTitle()).toBe(
      'Desarrollador Backend | job-radar',
    );
    const posting = page.querySelector<HTMLAnchorElement>('a.primary');
    expect(posting?.textContent).toContain('Ver aviso en empleos.example');
    expect(posting?.rel).toBe('noopener');
    expect(posting?.target).toBe('_blank');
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
    expect(texts('.other')).toEqual([
      'También: Tope 60: piden más experiencia de la que tenés',
    ]);
    expect(page.querySelectorAll('.part')).toHaveLength(4);
    expect(page.querySelectorAll('.part.over')).toHaveLength(3);
    expect(
      page.querySelector('[role=img]')?.getAttribute('aria-label'),
    ).toContain('Suma 90 de 100.');
  });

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
      'Qué piden y qué tenés',
      'Antes de postular',
      'Poné primero en el CV',
      'Proyecto para compartir',
      'Puntos por grupo',
    ]);
    expect(texts('.case')[0]).toContain('Tienda Inventada');
  });

  it('hides what is empty, such as the reason', async () => {
    const { page, texts } = await openAnalyzed({ reason: '', groups: [] });
    expect(texts('h2')).toEqual([]);
    expect(page.querySelector('.reason')).toBeNull();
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
    api
      .expectOne('/api/openings/1')
      .flush({ ...anOpening(), description: 'Texto inventado.' });
    await settle();
    expect(texts('h1')).toEqual(['Desarrollador Backend']);
    expect(texts('.notice')[0]).toContain('La IA todavía no leyó esta vacante');
    expect(texts('.description p')).toEqual(['Texto inventado.']);
    expect(page.querySelector('.score')).toBeNull();
  });

  it('says when no opening has that id', async () => {
    const { api, page, settle, texts } = await openPanel('/vacantes/999');
    api.expectOne('/api/analyses/999').flush({}, NOT_FOUND);
    api.expectOne('/api/openings/999').flush({}, NOT_FOUND);
    await settle();
    expect(texts('h1')).toEqual(['No encontramos esa vacante']);
    expect(page.querySelector('.back')?.getAttribute('href')).toBe('/vacantes');
  });

  it('does not ask the API for an id that is not a number', async () => {
    const { api, texts } = await openPanel('/vacantes/hola');
    api.verify();
    expect(texts('h1')).toEqual(['No encontramos esa vacante']);
  });

  it('says when the API is down, and tries again', async () => {
    const { api, click, settle, texts } = await openPanel('/vacantes/1');
    api
      .expectOne('/api/analyses/1')
      .flush('', { status: 500, statusText: 'Error' });
    await settle();
    expect(texts('[role=alert]')).toEqual([
      'No pudimos leer las vacantes. Fijate que la API esté corriendo.',
    ]);
    await click('app-load-error button');
    api
      .expectOne('/api/analyses/1')
      .flush({ ...anExplanation(), opening: anOpening() });
    await settle();
    expect(texts('h1')).toEqual(['Desarrollador Backend']);
  });
});
