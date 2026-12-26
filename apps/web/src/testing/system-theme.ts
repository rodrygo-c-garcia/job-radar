import { vi } from 'vitest';
import type { ThemeName } from '../app/core/theme';

/** The test browser has no `matchMedia`. */
export function stubSystemTheme(initial: ThemeName) {
  const query = Object.assign(new EventTarget(), {
    matches: initial === 'dark',
  });
  vi.stubGlobal('matchMedia', () => query);
  return {
    change: (theme: ThemeName) => {
      query.matches = theme === 'dark';
      query.dispatchEvent(new Event('change'));
    },
  };
}
