import { computed, Service, signal } from '@angular/core';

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

/** More of them would cover a phone. */
const MAX_TOASTS = 3;

interface TopicToast {
  topic: string;
  toast: Toast;
}

/**
 * Short messages over any page. A new one replaces the one of its topic, so what
 * it says is always true, and stays next to the ones of the others.
 */
@Service()
export class Toaster {
  private readonly shown = signal<readonly TopicToast[]>([]);
  /** The oldest first. */
  readonly toasts = computed(() => this.shown().map(({ toast }) => toast));
  /** The newest one. */
  readonly toast = computed(() => this.toasts().at(-1) ?? null);

  private readonly timers = new Map<Toast, ReturnType<typeof setTimeout>>();

  /** The ones without a topic have the same one. */
  show(text: string, action?: ToastAction, topic = ''): void {
    const toast: Toast = action
      ? { text, action: { ...action, run: () => this.run(toast, action) } }
      : { text };
    const others = this.shown().filter((one) => one.topic !== topic);
    this.keep([...others, { topic, toast }].slice(-MAX_TOASTS));
    this.start(toast);
  }

  /** While the user is on one, so that none leaves under the pointer. */
  hold(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  release(): void {
    for (const toast of this.toasts()) this.start(toast);
  }

  /** The newest one, or another one. */
  close(toast = this.toast()): void {
    this.keep(this.shown().filter((one) => one.toast !== toast));
  }

  private run(toast: Toast, action: ToastAction): void {
    this.close(toast);
    action.run();
  }

  private start(toast: Toast): void {
    clearTimeout(this.timers.get(toast));
    this.timers.set(
      toast,
      setTimeout(() => this.close(toast), VISIBLE_MS),
    );
  }

  /** The rest goes away, with its time. */
  private keep(shown: readonly TopicToast[]): void {
    this.shown.set(shown);
    const kept = this.toasts();
    for (const [toast, timer] of this.timers) {
      if (kept.includes(toast)) continue;
      clearTimeout(timer);
      this.timers.delete(toast);
    }
  }
}
