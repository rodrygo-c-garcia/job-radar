import { computed, linkedSignal, type Signal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';

export interface Reading<T> {
  value: T;
  /** When it arrived. */
  at: Date;
}

export interface KeptReading<T> {
  /** The last good one, also while another is on its way or after it fails. */
  last: Signal<Reading<T> | null>;
  isLoading: Signal<boolean>;
  hasFailed: Signal<boolean>;
  /** Nothing is asked before the first time. It cancels the one on its way. */
  refresh: () => void;
}

/**
 * Something of the API that several pages show. It is kept, so that going back
 * to a page shows it at once while it is read again.
 */
export function keptReading<T>(read: () => Observable<T>): KeptReading<T> {
  const times = signal(0);
  const resource = rxResource({
    params: () => times() || undefined,
    stream: read,
  });
  const last = linkedSignal<Reading<T> | null, Reading<T> | null>({
    source: () =>
      resource.hasValue() ? { value: resource.value(), at: new Date() } : null,
    computation: (reading, previous) => reading ?? previous?.value ?? null,
  });
  return {
    last: last.asReadonly(),
    isLoading: resource.isLoading,
    hasFailed: computed(() => resource.status() === 'error'),
    refresh: () => times.update((count) => count + 1),
  };
}
