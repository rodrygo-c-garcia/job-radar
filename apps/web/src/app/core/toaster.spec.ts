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
