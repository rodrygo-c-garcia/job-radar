import { describe, expect, it } from 'vitest';
import { DOWN, openPanel } from '../../testing/panel';
import { aProfile } from '../../testing/profile';
import type { ProfileResponse } from './profile';

const anAnswer = (changes: Partial<ProfileResponse> = {}): ProfileResponse => ({
  loadedAt: '2020-01-01T15:00:00.000Z',
  profile: aProfile(),
  displayName: 'Ana',
  analysis: { isOn: true, model: 'some-model' },
  minimumAlertScore: 50,
  ...changes,
});

async function openProfile(answer: ProfileResponse) {
  const panel = await openPanel('/perfil');
  panel.api.expectOne('/api/profile').flush(answer);
  await panel.settle();
  return panel;
}

describe('ProfilePage', () => {
  it('shows what the AI knows', async () => {
    const { page, texts } = await openProfile(anAnswer());
    expect(texts('.page-head .tag')).toEqual([
      'Cargado el 1 ene 2020 a las 11:00',
    ]);
    expect(texts('.page-head p')[0]).toContain(
      'Nunca le llegan tu nombre, tu teléfono ni tu correo.',
    );
    expect(texts('h2')).toEqual([
      'Lo que más usás',
      'El análisis',
      'Cuándo te avisa',
      'Qué buscás',
      'Dónde trabajaste',
      'Proyectos que puede citar',
    ]);
    expect(texts('.main-skills li')).toEqual(['Java', 'Spring Boot']);
    expect(texts('.unsure li')).toEqual(['Kubernetes', 'AWS']);
    expect(texts('.levels li')).toEqual([
      'Menos de 50 No se muestra',
      '50 a 74 Te avisa',
      '75 o más Aplicá ya',
    ]);
    expect(texts('.timeline li')).toEqual([
      'Desarrolladora backend Hoteles Inventados 2022 - 2025',
    ]);
    expect(texts('.cards li')).toEqual([
      'Inventario Simple 2024 En producción ' +
        'Inventario para tiendas pequeñas. Java, Angular ' +
        'Planeado: Redis. Todavía no cuenta.',
    ]);
    expect(texts('.status.on')).toEqual(['Activo']);
    expect(texts('.side .card')[0]).toContain('Modelo de IA Some Model');
    expect(page.querySelector('.model svg')).not.toBeNull();
  });

  it('has its shape until it is read, with the titles that it knows', async () => {
    const { api, go, page, settle, shapes, texts } = await openPanel('/perfil');
    expect(shapes()).toBeGreaterThan(0);
    expect(texts('[role=status]')).toEqual(['Leyendo tu perfil…']);
    expect(texts('.skeleton h2').filter(Boolean)).toEqual([
      'El análisis',
      'Cuándo te avisa',
    ]);
    api.expectOne('/api/profile').flush(anAnswer());
    await settle();
    expect(shapes()).toBe(0);
    expect(page.querySelector('[role=status]')).toBeNull();

    await go('/');
    await go('/perfil');
    api.expectOne('/api/profile');
    expect(shapes()).toBe(0);
    expect(texts('.main-skills li')).toEqual(['Java', 'Spring Boot']);
  });

  it('links each project to its page, in another tab', async () => {
    const url = 'https://ana.example/inventario';
    const { page } = await openProfile(
      anAnswer({ caseUrls: { 'inventario-simple': url } }),
    );
    const link = page.querySelector<HTMLAnchorElement>('.cards a');
    expect(link?.href).toBe(url);
    expect(link?.target).toBe('_blank');
    expect(link?.rel).toBe('noopener');
    expect(link?.textContent).toBe(
      'Inventario Simple (se abre en otra pestaña)',
    );
    expect(page.querySelectorAll('.cards .circle')).toHaveLength(1);
  });

  it.each([
    ['without an address', {}],
    ['with one that is not of the web', { 'inventario-simple': 'data:,x' }],
  ])('does not link a project %s', async (_, caseUrls) => {
    const { page, texts } = await openProfile(anAnswer({ caseUrls }));
    expect(texts('.cards h3')).toEqual(['Inventario Simple']);
    expect(page.querySelectorAll('.cards a, .cards .circle')).toHaveLength(0);
    expect(page.querySelector('.cards .hoverable')).toBeNull();
  });

  it('has the logo of a technology, or the icon of its kind', async () => {
    const { page } = await openProfile(anAnswer());
    const [java, spring] = page.querySelectorAll(
      '.main-skills app-technology-sign',
    );
    expect(java?.classList.contains('quiet')).toBe(true);
    expect(java?.querySelector('app-icon')).not.toBeNull();
    expect(spring?.classList.contains('quiet')).toBe(false);
    expect(spring?.querySelector('path')?.getAttribute('fill')).toMatch(
      /^#[\dA-F]{6}$/,
    );
    // Java has no logo, but its name is with the others.
    expect(page.querySelectorAll('.cards app-technology-sign')).toHaveLength(1);
  });

  it('uses the lowest score of the API', async () => {
    const { texts } = await openProfile(anAnswer({ minimumAlertScore: 60 }));
    expect(texts('.levels li')[1]).toBe('60 a 74 Te avisa');
  });

  it('leaves out the parts without data', async () => {
    const { texts } = await openProfile(
      anAnswer({
        profile: aProfile({
          notConfirmed: [],
          limits: [],
          experience: [],
          cases: [],
        }),
      }),
    );
    expect(texts('h2')).toEqual([
      'Lo que más usás',
      'El análisis',
      'Cuándo te avisa',
      'Qué buscás',
    ]);
  });

  it('says what is missing when the analysis is off', async () => {
    const { texts } = await openProfile(
      anAnswer({ analysis: { isOn: false, model: 'some-model' } }),
    );
    expect(texts('.status')).toEqual(['Apagado']);
    expect(texts('.status.on')).toEqual([]);
    expect(texts('.side')[0]).toContain('Falta GEMINI_API_KEY');
  });

  it('says how to add a profile', async () => {
    const { texts } = await openProfile(
      anAnswer({
        loadedAt: null,
        profile: null,
        analysis: { isOn: false, model: 'some-model' },
      }),
    );
    expect(texts('.page-head .tag')).toEqual(['Sin perfil']);
    expect(texts('h2')).toEqual([
      'Todavía no hay un perfil',
      'El análisis',
      'Cuándo te avisa',
    ]);
    expect(texts('.steps li')).toHaveLength(3);
    expect(texts('.side')[0]).toContain(
      'Apagado Se prende cuando haya un perfil.',
    );
  });

  it('says when the API is down, and tries again', async () => {
    const { api, click, settle, shapes, texts } = await openPanel('/perfil');
    api.expectOne('/api/profile').flush('', DOWN);
    await settle();
    expect(shapes()).toBe(0);
    expect(texts('[role=alert]')).toEqual([
      'No pudimos leer tu perfil. Fijate que la API esté corriendo.',
    ]);
    await click('app-load-error button');
    api.expectOne('/api/profile').flush(anAnswer());
    await settle();
    expect(texts('[role=alert]')).toEqual([]);
  });
});
