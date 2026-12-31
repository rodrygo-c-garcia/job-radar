import { describe, expect, it } from 'vitest';
import { finderOf } from './plain-text';

describe('finderOf', () => {
  it.each([
    ['', true],
    ['   ', true],
    ['compania', true],
    ['  VALLE  comp ', true],
    ['valle nada', false],
  ])('"%s" in "Compañía del Valle" is %s', (words, isFound) => {
    expect(finderOf(words)('Compañía del Valle')).toBe(isFound);
  });
});
