import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOWN, settle } from '../testing/panel';
import { stubSystemTheme } from '../testing/system-theme';
import { App } from './app';
import { Toaster } from './core/toaster';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let page: HTMLElement;
  let api: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
    stubSystemTheme('light');
    vi.stubGlobal('scrollTo', () => {});
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', pathMatch: 'full', children: [] },
          { path: 'vacantes', children: [] },
          { path: 'vacantes/:id', children: [] },
          { path: 'fuentes', children: [] },
        ]),
      ],
    });
    fixture = TestBed.createComponent(App);
    page = fixture.nativeElement as HTMLElement;
    document.body.append(page);
    api = TestBed.inject(HttpTestingController);
    await TestBed.inject(Router).navigateByUrl('/vacantes');
    await settle();
  });
  afterEach(() => vi.unstubAllGlobals());

  const brand = () =>
    page.querySelector('.brand')?.textContent.replace(/\s+/g, ' ').trim();

  it('says for whom it is', async () => {
    api.expectOne('/api/profile').flush({ displayName: 'Ana' });
    await settle();
    expect(brand()).toBe('Job Radar para Ana');
  });

  it('is only Job Radar without a name', async () => {
    api.expectOne('/api/profile').flush({ displayName: null });
    await settle();
    expect(brand()).toBe('Job Radar');
  });

  it('is only Job Radar when the API is down', async () => {
    api.expectOne('/api/profile').flush('', DOWN);
    await settle();
    expect(brand()).toBe('Job Radar');
  });

  it.each([
    ['/', []],
    ['/vacantes?ver=todas', ['Vacantes']],
    ['/vacantes/1', ['Vacantes']],
    ['/fuentes', ['Fuentes']],
  ])('marks the page of now in %s', async (url, current) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await settle();
    const names = (selector: string) =>
      [...page.querySelectorAll(selector)].map((link) =>
        link.textContent.trim(),
      );
    expect(names('nav a')).toEqual(['Vacantes', 'Fuentes', 'Perfil']);
    expect(names('nav [aria-current="page"]')).toEqual(current);
  });

  it('switches the theme, and says what the button will do', async () => {
    const button = page.querySelector<HTMLElement>('.theme')!;
    expect(button.getAttribute('aria-label')).toBe('Usar el tema oscuro');
    button.click();
    await settle();
    expect(button.getAttribute('aria-label')).toBe('Usar el tema claro');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  describe('toast', () => {
    const region = () => page.querySelector<HTMLElement>('[role=status]')!;

    it('is announced and does not take the focus', async () => {
      page.querySelector<HTMLElement>('.theme')!.focus();
      expect(region().textContent.trim()).toBe('');
      TestBed.inject(Toaster).show('Descartada');
      await settle();
      expect(region().textContent.trim()).toBe('Descartada');
      expect(document.activeElement).toBe(page.querySelector('.theme'));
    });

    it('gives the focus back when its button goes away', async () => {
      const before = page.querySelector<HTMLElement>('.theme')!;
      const run = vi.fn(() => TestBed.inject(Toaster).show('Listo'));
      TestBed.inject(Toaster).show('Descartada', { name: 'Deshacer', run });
      await settle();
      before.focus();
      const undo = region().querySelector('button')!;
      undo.focus();
      undo.click();
      await settle();
      expect(run).toHaveBeenCalledOnce();
      expect(region().textContent.trim()).toBe('Listo');
      expect(document.activeElement).toBe(before);
    });
  });
});
