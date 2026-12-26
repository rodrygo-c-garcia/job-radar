import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Theme, THEME_KEY } from './theme';

const root = document.documentElement;

describe('Theme', () => {
  beforeEach(() => {
    localStorage.clear();
    delete root.dataset['theme'];
  });
  afterEach(() => vi.restoreAllMocks());

  it('follows the system without a stored choice', () => {
    expect(TestBed.inject(Theme).choice()).toBe('system');
    expect(root.dataset['theme']).toBeUndefined();
  });

  it.each(['light', 'dark'] as const)('uses the stored theme %s', (stored) => {
    localStorage.setItem(THEME_KEY, stored);
    expect(TestBed.inject(Theme).choice()).toBe(stored);
    expect(root.dataset['theme']).toBe(stored);
  });

  it('follows the system when the stored text is not a theme', () => {
    localStorage.setItem(THEME_KEY, 'sepia');
    expect(TestBed.inject(Theme).choice()).toBe('system');
  });

  it('applies and stores a choice, and forgets it for the system', () => {
    const theme = TestBed.inject(Theme);
    theme.choose('dark');
    expect(root.dataset['theme']).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');

    theme.choose('system');
    expect(root.dataset['theme']).toBeUndefined();
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it('works when the browser blocks the storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const theme = TestBed.inject(Theme);
    expect(theme.choice()).toBe('system');

    theme.choose('light');
    expect(theme.choice()).toBe('light');
    expect(root.dataset['theme']).toBe('light');
  });
});
