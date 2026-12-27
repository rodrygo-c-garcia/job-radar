import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { aJob } from '../../../testing/openings';
import { addPanelHeader } from '../../core/panel-header';
import { Toaster } from '../../core/toaster';
import type { Mark, MarkStatus } from '../domain/opening';
import { Marks } from './marks';

const markOf = (status: MarkStatus, reason: string | null = null): Mark => ({
  status,
  reason,
});
const FAILED = { status: 502, statusText: 'Bad Gateway' };
const turn = () => new Promise((resolve) => setTimeout(resolve));

describe('Marks', () => {
  const job = aJob(1, 90);
  let marks: Marks;
  let toaster: Toaster;
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([addPanelHeader])),
        provideHttpClientTesting(),
      ],
    });
    marks = TestBed.inject(Marks);
    toaster = TestBed.inject(Toaster);
    api = TestBed.inject(HttpTestingController);
  });
  afterEach(() => api.verify());

  /** The only request that waits. */
  const save = (id = 1) => api.expectOne(`/api/openings/${id}/mark`);
  /** Saves it, and gives the request. */
  const answer = async (mark: Mark) => {
    const sent = save();
    sent.flush({ ...mark, changedAt: '2026-12-26T19:00:00.000Z' });
    await turn();
    return sent.request;
  };
  const fail = async () => {
    save().flush('', FAILED);
    await turn();
  };
  const undo = () => toaster.toast()?.action?.run();
  const toastText = () => toaster.toast()?.text;

  it('shows a change at once and sends it with the header', async () => {
    marks.decide(job, markOf('interested'));
    expect(marks.of(job).status).toBe('interested');
    expect(toastText()).toBe('Guardada en Me interesan');

    const request = await answer(markOf('interested'));
    expect(request.method).toBe('PUT');
    expect(request.headers.get('X-Job-Radar')).toBe('panel');
    expect(request.body).toEqual({ status: 'interested', reason: null });
    expect(marks.of(job).status).toBe('interested');
  });

  it('is sent although the tab closes meanwhile', () => {
    marks.decide(job, markOf('interested'));
    expect(save().request.keepalive).toBe(true);
  });

  it('can undo two marks, made one after the other', async () => {
    const other = aJob(2, 80);
    marks.decide(job, markOf('interested'));
    save(1).flush(markOf('interested'));
    marks.decide(other, markOf('applied'));
    save(2).flush(markOf('applied'));
    await turn();
    expect(toaster.toasts().map(({ text }) => text)).toEqual([
      'Guardada en Me interesan',
      'Quedó como postulada. ¡Suerte!',
    ]);

    toaster.toasts()[0]!.action!.run();
    expect(marks.of(job).status).toBe('new');
    expect(marks.of(other).status).toBe('applied');
    toaster.toasts()[0]!.action!.run();
    expect(marks.of(other).status).toBe('new');
    expect(save(1).request.body).toEqual(markOf('new'));
    expect(save(2).request.body).toEqual(markOf('new'));
  });

  it('takes away the undo of a mark that failed, and not the other one', async () => {
    marks.decide(job, markOf('interested'));
    marks.decide(aJob(2, 80), markOf('applied'));
    save(2).flush(markOf('applied'));
    save(1).flush('', FAILED);
    await turn();
    expect(toaster.toasts()).toMatchObject([
      { text: 'Quedó como postulada. ¡Suerte!', action: { name: 'Deshacer' } },
      { text: 'No se pudo guardar. Probá de nuevo.' },
    ]);
  });

  it('has one message for each job', () => {
    marks.decide(job, markOf('interested'));
    marks.decide(job, markOf('applied'));
    save();
    expect(toaster.toasts()).toHaveLength(1);
  });

  it('sends the reason of a discarded one', async () => {
    marks.decide(job, markOf('discarded', 'No es mi stack'));
    const { body } = await answer(markOf('discarded', 'No es mi stack'));
    expect(body).toEqual({
      status: 'discarded',
      reason: 'No es mi stack',
    });
    expect(marks.of(job).reason).toBe('No es mi stack');
  });

  it('undoes to the previous mark, even a new one', async () => {
    marks.decide(job, markOf('interested'));
    await answer(markOf('interested'));
    undo();
    expect(marks.of(job).status).toBe('new');
    expect(toaster.toast()?.action).toBeUndefined();
    const { body } = await answer(markOf('new'));
    expect(body).toEqual({ status: 'new', reason: null });
  });

  it('undoes to the reason that it had', async () => {
    const discarded = aJob(1, 90, {}, { mark: markOf('discarded', 'Lejos') });
    marks.decide(discarded, markOf('seen'));
    await answer(markOf('seen'));
    undo();
    const { body } = await answer(markOf('discarded', 'Lejos'));
    expect(body).toEqual({
      status: 'discarded',
      reason: 'Lejos',
    });
    expect(marks.of(discarded)).toMatchObject(markOf('discarded', 'Lejos'));
  });

  it('goes back and says it when the API fails', async () => {
    marks.decide(job, markOf('applied'));
    await fail();
    expect(marks.of(job).status).toBe('new');
    expect(toaster.toast()).toEqual({
      text: 'No se pudo guardar. Probá de nuevo.',
    });
  });

  it('keeps the change when its undo fails', async () => {
    marks.decide(job, markOf('applied'));
    await answer(markOf('applied'));
    undo();
    await fail();
    expect(marks.of(job).status).toBe('applied');
    expect(toastText()).toBe('No se pudo guardar. Probá de nuevo.');
  });

  it('sends an undo only after the change that is being saved', async () => {
    marks.decide(job, markOf('interested'));
    undo();
    expect(marks.of(job).status).toBe('new');
    // One request, still the first one.
    const first = await answer(markOf('interested'));
    expect(first.body).toMatchObject({ status: 'interested' });
    expect(marks.of(job).status).toBe('new');
    const second = await answer(markOf('new'));
    expect(second.body).toMatchObject({ status: 'new' });
    expect(marks.of(job).status).toBe('new');
  });

  it('ends in the last of several quick changes', async () => {
    marks.decide(job, markOf('interested'));
    marks.decide(job, markOf('seen'));
    marks.decide(job, markOf('applied'));
    await answer(markOf('interested'));
    const { body } = await answer(markOf('applied'));
    expect(body).toMatchObject({ status: 'applied' });
    expect(marks.of(job).status).toBe('applied');
  });

  it('does not complain of a failure that a later change replaced', async () => {
    marks.decide(job, markOf('interested'));
    marks.decide(job, markOf('applied'));
    await fail();
    expect(marks.of(job).status).toBe('applied');
    expect(toastText()).toBe('Quedó como postulada. ¡Suerte!');
    await answer(markOf('applied'));
  });

  it('goes back to what the API last saved', async () => {
    marks.decide(job, markOf('interested'));
    marks.decide(job, markOf('applied'));
    await answer(markOf('interested'));
    await fail();
    expect(marks.of(job).status).toBe('interested');
  });

  it('does not make a job wait for another one', () => {
    marks.decide(job, markOf('interested'));
    marks.decide(aJob(2, 80), markOf('applied'));
    save(1);
    save(2);
  });

  it('is of every posting of the job', async () => {
    const twin = (id: number, other: number) =>
      aJob(id, 90, {}, { sameJob: [{ openingId: other, url: '' }] });
    marks.decide(twin(1, 7), markOf('applied'));
    expect(marks.of(twin(7, 1)).status).toBe('applied');
    await answer(markOf('applied'));
  });

  describe('see', () => {
    it('turns a new one into seen, quietly', async () => {
      marks.see(job);
      expect(marks.of(job).status).toBe('seen');
      expect(toaster.toast()).toBeNull();
      await answer(markOf('seen'));
    });

    it('does not touch the others', () => {
      marks.see(aJob(1, 90, {}, { status: 'interested' }));
      marks.see(aJob(2, 90, {}, { status: 'seen' }));
    });

    it('fails quietly too', async () => {
      marks.see(job);
      await fail();
      expect(marks.of(job).status).toBe('new');
      expect(toaster.toast()).toBeNull();
    });

    it('does not hide the failure of a change made meanwhile', async () => {
      marks.see(job);
      marks.decide(job, markOf('applied'));
      await answer(markOf('seen'));
      await fail();
      expect(marks.of(job).status).toBe('seen');
      expect(toastText()).toBe('No se pudo guardar. Probá de nuevo.');
    });
  });

  describe('after reading the jobs again', () => {
    const read = aJob(1, 90, {}, { status: 'applied' });

    it('believes the API', async () => {
      marks.decide(job, markOf('interested'));
      await answer(markOf('interested'));
      const reading = marks.startReading();
      marks.forget(reading);
      expect(marks.of(read).status).toBe('applied');
    });

    it('keeps a change that was not saved when the reading started', async () => {
      marks.decide(job, markOf('interested'));
      const reading = marks.startReading();
      marks.forget(reading);
      expect(marks.of(read).status).toBe('interested');
      await answer(markOf('interested'));
      marks.forget(reading);
      expect(marks.of(read).status).toBe('interested');
    });

    it('keeps what the API has when an undo fails after another reading', async () => {
      marks.decide(job, markOf('applied'));
      await answer(markOf('applied'));
      marks.forget(marks.startReading());
      undo();
      await fail();
      expect(marks.of(read).status).toBe('applied');
    });

    it('learns the mark of one job for the list that was read before', async () => {
      marks.learn(read, marks.startReading());
      expect(marks.of(job).status).toBe('applied');

      const reading = marks.startReading();
      marks.decide(job, markOf('seen'));
      await answer(markOf('seen'));
      marks.learn(read, reading);
      expect(marks.of(job).status).toBe('seen');
    });
  });
});
