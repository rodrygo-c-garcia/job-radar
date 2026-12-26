import { DestroyRef, inject, signal, type WritableSignal } from '@angular/core';

const CLOCK_MS = 10_000;

/** The time of now, for what counts minutes on the screen. */
export function injectNow(): WritableSignal<Date> {
  const now = signal(new Date());
  const clock = setInterval(() => now.set(new Date()), CLOCK_MS);
  inject(DestroyRef).onDestroy(() => clearInterval(clock));
  return now;
}
