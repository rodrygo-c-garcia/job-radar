import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DOWN, settle } from '../../../testing/panel';
import { aRun, aSource } from '../../../testing/sources';
import { addPanelHeader } from '../../core/panel-header';
import { Toaster } from '../../core/toaster';
import type { Source } from '../domain/source';
import { Sources } from './sources';

describe('Sources', () => {
  let sources: Sources;
  let toaster: Toaster;
  let api: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([addPanelHeader])),
        provideHttpClientTesting(),
      ],
    });
    sources = TestBed.inject(Sources);
    toaster = TestBed.inject(Toaster);
    api = TestBed.inject(HttpTestingController);
    sources.refresh();
    await answer([aSource({ id: 'a:1' }), aSource({ id: 'b' })]);
  });

  /** Answers the reading of the list. */
  const answer = async (list: Source[]) => {
    await settle();
    api.expectOne('/api/sources').flush(list);
    await settle();
  };
  const first = () => sources.all()![0]!;
  const toastText = () => toaster.toast()?.text;

  describe('switch', () => {
    const request = () => api.expectOne('/api/sources/a%3A1');

    it('shows it at once, saves it and reads the list again', async () => {
      sources.switch(first(), false);
      expect(first().enabled).toBe(false);
      expect(sources.isSaving('a:1')).toBe(true);
      expect(toastText()).toBe('Apagaste empleos.example');

      const sent = request();
      expect(sent.request.method).toBe('PUT');
      expect(sent.request.headers.get('X-Job-Radar')).toBe('panel');
      expect(sent.request.body).toEqual({ enabled: false });
      sent.flush(aSource({ id: 'a:1', enabled: false }));
      await answer([aSource({ id: 'a:1', enabled: false, nextRunAt: null })]);
      expect(first()).toMatchObject({ enabled: false, nextRunAt: null });
      expect(sources.isSaving('a:1')).toBe(false);
    });

    it('can be undone', async () => {
      sources.switch(first(), false);
      request().flush(aSource({ enabled: false }));
      await settle();
      toaster.toast()?.action?.run();
      expect(first().enabled).toBe(true);
      const sent = request();
      expect(sent.request.body).toEqual({ enabled: true });
      sent.flush(aSource());
    });

    it('keeps what the API has when an undo fails', async () => {
      const off = aSource({ id: 'a:1', enabled: false });
      sources.switch(first(), false);
      request().flush(off);
      // The list is read again, so the change is not needed any more.
      await answer([off]);
      toaster.toast()?.action?.run();
      request().flush('', DOWN);
      await settle();
      expect(first().enabled).toBe(false);
    });

    it('goes back when the API fails', async () => {
      sources.switch(first(), false);
      request().flush('', DOWN);
      await settle();
      expect(first().enabled).toBe(true);
      expect(toaster.toast()).toEqual({
        text: 'No se pudo guardar. Probá de nuevo.',
      });
    });
  });

  describe('read', () => {
    const request = () => api.expectOne('/api/sources/a%3A1/runs');

    it('starts one, and tells its result when it ends', async () => {
      void sources.read(first());
      const sent = request();
      expect(sent.request.method).toBe('POST');
      expect(sent.request.headers.get('X-Job-Radar')).toBe('panel');
      sent.flush(aSource({ isRunning: true }), {
        status: 202,
        statusText: 'Accepted',
      });
      await answer([aSource({ id: 'a:1', isRunning: true })]);
      expect(first().isRunning).toBe(true);
      expect(toaster.toast()).toBeNull();

      const lastRun = aRun({
        added: 2,
        finishedAt: '2026-12-26T20:00:00.000Z',
      });
      sources.refresh();
      await answer([aSource({ id: 'a:1', lastRun })]);
      expect(toastText()).toBe(
        'empleos.example: leída, 2 vacantes nuevas de todo tipo',
      );

      // Only once.
      toaster.close();
      sources.refresh();
      await answer([aSource({ id: 'a:1', lastRun })]);
      expect(toaster.toast()).toBeNull();
    });

    it('tells the result of one that ends before it is asked', async () => {
      void sources.read(first());
      request().flush(aSource());
      const lastRun = aRun({
        status: 'failed',
        finishedAt: '2026-12-26T20:00:00.000Z',
      });
      await answer([aSource({ id: 'a:1', lastRun })]);
      expect(toastText()).toBe('empleos.example: no se pudo leer');
    });

    it.each([
      [409, {}, 'Ahora no se puede leer'],
      [429, { 'Retry-After': '300' }, 'Podés repetirla en 5 min.'],
      [500, {}, 'No se pudo empezar la lectura'],
    ])(
      'explains a %s and reads the list again',
      async (status, headers, text) => {
        void sources.read(first());
        request().flush({}, { status, statusText: 'No', headers });
        await answer([aSource({ id: 'a:1' })]);
        expect(toastText()).toContain(text);
      },
    );

    it('says nothing of a read that the user did not ask for', async () => {
      sources.refresh();
      await answer([aSource({ id: 'a:1', isRunning: true })]);
      sources.refresh();
      await answer([aSource({ id: 'a:1' })]);
      expect(toaster.toast()).toBeNull();
    });
  });
});
