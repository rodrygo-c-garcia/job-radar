import { DOCUMENT, inject, Service, signal } from '@angular/core';

export const THEMES = [
  { value: 'system', name: 'Sistema' },
  { value: 'light', name: 'Claro' },
  { value: 'dark', name: 'Oscuro' },
] as const;

export type ThemeChoice = (typeof THEMES)[number]['value'];

/** index.html reads the same key before the first paint. */
export const THEME_KEY = 'job-radar-theme';

/**
 * The theme that the user chose. `data-theme` in the root element carries it to
 * the styles, and without it they follow the system.
 */
@Service()
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly chosen = signal<ThemeChoice>(this.read());

  readonly choice = this.chosen.asReadonly();

  constructor() {
    this.apply(this.chosen());
  }

  choose(choice: ThemeChoice): void {
    this.chosen.set(choice);
    this.apply(choice);
    this.write(choice);
  }

  private apply(choice: ThemeChoice): void {
    const { dataset } = this.document.documentElement;
    if (choice === 'system') delete dataset['theme'];
    else dataset['theme'] = choice;
  }

  // The browser can block the storage. Then the choice lasts until a reload.

  private read(): ThemeChoice {
    try {
      const stored = this.document.defaultView?.localStorage.getItem(THEME_KEY);
      return THEMES.find(({ value }) => value === stored)?.value ?? 'system';
    } catch {
      return 'system';
    }
  }

  private write(choice: ThemeChoice): void {
    try {
      const storage = this.document.defaultView?.localStorage;
      if (choice === 'system') storage?.removeItem(THEME_KEY);
      else storage?.setItem(THEME_KEY, choice);
    } catch {
      // Nothing to do: the theme is already applied.
    }
  }
}
