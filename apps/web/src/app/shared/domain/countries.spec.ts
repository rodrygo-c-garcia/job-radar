import { describe, expect, it } from 'vitest';
import { countryName, namesInWords } from './countries';

describe('countryName', () => {
  it.each([
    ['BO', 'Bolivia'],
    ['PE', 'Perú'],
    // None of them is in a list of the panel.
    ['MX', 'México'],
    ['UY', 'Uruguay'],
    ['cl', 'Chile'],
  ])('says %s in Spanish', (code, name) => {
    expect(countryName(code)).toBe(name);
  });

  it.each(['', 'ZZ', 'QX', 'CHL', '1', 'c l', 'latam'])(
    'does not know "%s"',
    (code) => {
      expect(countryName(code)).toBeNull();
    },
  );
});

describe('namesInWords', () => {
  it.each([
    [[], 'y', ''],
    [['Chile'], 'y', 'Chile'],
    [['Chile', 'Perú'], 'y', 'Chile y Perú'],
    [['Chile', 'Perú'], 'o', 'Chile o Perú'],
    [['Chile', 'Italia'], 'y', 'Chile e Italia'],
    [['Chile', 'Perú', 'Colombia'], 'y', 'Chile, Perú y Colombia'],
  ] as const)('joins %j with "%s"', (names, joiner, text) => {
    expect(namesInWords(names, joiner)).toBe(text);
  });
});
