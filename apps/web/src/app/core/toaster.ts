import { Service, signal } from '@angular/core';

export interface ToastAction {
  name: string;
  run: () => void;
}

export interface Toast {
  text: string;
  action?: ToastAction;
}

export const SAVE_FAILED = 'No se pudo guardar. Probá de nuevo.';

const VISIBLE_MS = 8000;

/** One short message at a time, over any page. */
@Service()
export class Toaster {
  private readonly shown = signal<Toast | null>(null);
  readonly toast = this.shown.asReadonly();

  private timer: ReturnType<typeof setTimeout> | undefined;

  show(text: string, action?: ToastAction): void {
    this.shown.set(action ? { text, action } : { text });
    this.release();
  }

  /** While the user is on it, so that it does not leave under the pointer. */
  hold(): void {
    clearTimeout(this.timer);
  }

  release(): void {
    this.hold();
    this.timer = setTimeout(() => this.close(), VISIBLE_MS);
  }

  close(): void {
    this.hold();
    this.shown.set(null);
  }
}
