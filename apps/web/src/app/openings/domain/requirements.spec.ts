import { describe, expect, it } from 'vitest';
import type { Requirement } from './explanation';
import { caseName, mostMissingFirst, statusText } from './requirements';

const requirement = (
  text: string,
  status: Requirement['status'],
): Requirement => ({
  text,
  kind: 'technology',
  status,
  importance: 'required',
  evidence: '',
});

describe('mostMissingFirst', () => {
  it('goes from missing to met and keeps the order inside each', () => {
    const sorted = mostMissingFirst([
      requirement('a', 'met'),
      requirement('b', 'partial'),
      requirement('c', 'missing'),
      requirement('d', 'met'),
      requirement('e', 'missing'),
    ]);
    expect(sorted.map(({ text }) => text)).toEqual(['c', 'e', 'b', 'a', 'd']);
  });
});

describe('statusText', () => {
  it.each([
    ['met', 'required', 'Cumplís'],
    ['partial', 'required', 'En parte'],
    ['missing', 'required', 'Te falta'],
    ['missing', 'desirable', 'Te falta, deseable'],
  ] as const)('%s and %s is "%s"', (status, importance, text) => {
    expect(statusText({ status, importance })).toBe(text);
  });
});

describe('caseName', () => {
  it('reads the id of a case', () => {
    expect(caseName('tienda-inventada')).toBe('Tienda Inventada');
    expect(caseName('api-de-reservas')).toBe('API de Reservas');
  });
});
