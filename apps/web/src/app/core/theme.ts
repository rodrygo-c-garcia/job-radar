import { computed, DOCUMENT, inject, Service, signal } from '@angular/core';

const THEMES = ['light', 'dark'] as const;

export type ThemeName = (typeof THEMES)[number];

/** index.html reads the same key before the first paint. */
export const THEME_KEY = 'job-radar-theme';

/**
 * The colors of the panel. They follow the system until the user switches them.
 * Then `data-theme` in the root element carries the choice to the styles.
 */
@Service()
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly chosen = signal<ThemeName | null>(this.read());
  private readonly system = signal<ThemeName>('light');

  readonly current = computed(() => this.chosen() ?? this.system());

  constructor() {
    // The service lives as long as the page, so it never stops listening.
    const isDark = matchMedia('(prefers-color-scheme: dark)');
    const follow = () => this.system.set(isDark.matches ? 'dark' : 'light');
    isDark.addEventListener('change', follow);
    follow();
    this.apply();
  }

  /** To the other one of what is on the screen. */
  toggle(): void {
    const theme = this.current() === 'dark' ? 'light' : 'dark';
    this.chosen.set(theme);
    this.apply();
    this.write(theme);
  }

  private apply(): void {
    const chosen = this.chosen();
    if (chosen) this.document.documentElement.dataset['theme'] = chosen;
  }

  // The browser can block the storage. Then the choice lasts until a reload.

  private read(): ThemeName | null {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      return THEMES.find((theme) => theme === stored) ?? null;
    } catch {
      return null;
    }
  }

  private write(theme: ThemeName): void {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Nothing to do: the theme is already applied.
    }
  }
}
