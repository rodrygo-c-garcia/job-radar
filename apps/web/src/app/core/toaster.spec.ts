import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from './toaster';

describe('Toaster', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const toaster = () => TestBed.inject(Toaster);

  it('shows a message for 8 seconds', () => {
    toaster().show('Listo');
    vi.advanceTimersByTime(7999);
    expect(toaster().toast()?.text).toBe('Listo');
    vi.advanceTimersByTime(1);
    expect(toaster().toast()).toBeNull();
  });

  it('gives a new message its own 8 seconds', () => {
    toaster().show('Uno');
    vi.advanceTimersByTime(5000);
    toaster().show('Dos');
    vi.advanceTimersByTime(7000);
    expect(toaster().toast()?.text).toBe('Dos');
    vi.advanceTimersByTime(1000);
    expect(toaster().toast()).toBeNull();
  });

  it('keeps the messages of different topics, each with its 8 seconds', () => {
    const texts = () =>
      toaster()
        .toasts()
        .map(({ text }) => text);
    toaster().show('Uno', undefined, 'a');
    vi.advanceTimersByTime(5000);
    toaster().show('Dos', undefined, 'b');
    expect(texts()).toEqual(['Uno', 'Dos']);
    expect(toaster().toast()?.text).toBe('Dos');
    vi.advanceTimersByTime(2999);
    expect(texts()).toEqual(['Uno', 'Dos']);
    vi.advanceTimersByTime(1);
    expect(texts()).toEqual(['Dos']);
    vi.advanceTimersByTime(4999);
    expect(texts()).toEqual(['Dos']);
    vi.advanceTimersByTime(1);
    expect(texts()).toEqual([]);
  });

  it('replaces the message of the same topic, also without one', () => {
    toaster().show('Uno');
    toaster().show('Dos', undefined, 'a');
    toaster().show('Tres');
    toaster().show('Cuatro', undefined, 'a');
    expect(toaster().toasts()).toEqual([{ text: 'Tres' }, { text: 'Cuatro' }]);
  });

  it('has 3 at most, without the oldest one', () => {
    for (const topic of ['a', 'b', 'c', 'd']) {
      toaster().show(topic, undefined, topic);
    }
    expect(toaster().toasts()).toEqual([
      { text: 'b' },
      { text: 'c' },
      { text: 'd' },
    ]);
  });

  it('takes away only the message whose action runs', () => {
    const run = vi.fn();
    toaster().show('Uno', { name: 'Deshacer', run }, 'a');
    toaster().show('Dos', { name: 'Deshacer', run: vi.fn() }, 'b');
    toaster().toasts()[0]!.action!.run();
    expect(run).toHaveBeenCalledOnce();
    expect(toaster().toasts()).toMatchObject([{ text: 'Dos' }]);
  });

  it('waits with every message while the user is on one', () => {
    toaster().show('Uno', undefined, 'a');
    toaster().show('Dos', undefined, 'b');
    toaster().hold();
    vi.advanceTimersByTime(60_000);
    expect(toaster().toasts()).toHaveLength(2);
    toaster().release();
    vi.advanceTimersByTime(8000);
    expect(toaster().toasts()).toEqual([]);
  });

  it('waits while the user is on it', () => {
    toaster().show('Uno');
    toaster().hold();
    vi.advanceTimersByTime(60_000);
    expect(toaster().toast()?.text).toBe('Uno');
    toaster().release();
    vi.advanceTimersByTime(8000);
    expect(toaster().toast()).toBeNull();
  });

  it('does not come back when the user leaves a closed one', () => {
    toaster().show('Uno');
    toaster().close();
    toaster().release();
    expect(toaster().toast()).toBeNull();
  });
});
