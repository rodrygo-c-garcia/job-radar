import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubSystemTheme } from '../../testing/system-theme';
import { Theme, THEME_KEY } from './theme';

const root = document.documentElement;

describe('Theme', () => {
  let system: ReturnType<typeof stubSystemTheme>;

  beforeEach(() => {
    localStorage.clear();
    delete root.dataset['theme'];
    system = stubSystemTheme('light');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('follows the system until the user chooses', () => {
    const theme = TestBed.inject(Theme);
    expect(theme.current()).toBe('light');
    expect(root.dataset['theme']).toBeUndefined();

    system.change('dark');
    expect(theme.current()).toBe('dark');
    expect(root.dataset['theme']).toBeUndefined();
  });

  it.each(['light', 'dark'] as const)('uses the stored theme %s', (stored) => {
    localStorage.setItem(THEME_KEY, stored);
    expect(TestBed.inject(Theme).current()).toBe(stored);
    expect(root.dataset['theme']).toBe(stored);
  });

  it('follows the system when the stored text is not a theme', () => {
    localStorage.setItem(THEME_KEY, 'sepia');
    expect(TestBed.inject(Theme).current()).toBe('light');
    expect(root.dataset['theme']).toBeUndefined();
  });

  it('switches from what is on the screen, and stores it', () => {
    system.change('dark');
    const theme = TestBed.inject(Theme);
    theme.toggle();
    expect(theme.current()).toBe('light');
    expect(root.dataset['theme']).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');

    theme.toggle();
    expect(theme.current()).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');

    system.change('light');
    expect(theme.current()).toBe('dark');
  });

  it('works when the browser blocks the storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const theme = TestBed.inject(Theme);
    expect(theme.current()).toBe('light');

    theme.toggle();
    expect(theme.current()).toBe('dark');
    expect(root.dataset['theme']).toBe('dark');
  });
});
