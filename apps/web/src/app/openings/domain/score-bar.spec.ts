import { describe, expect, it } from 'vitest';
import type { ScoreGroup } from './explanation';
import { scoreBar } from './score-bar';

const technologies = { name: 'technologies', points: 45, maximum: 45 };
const experience = { name: 'experience', points: 25, maximum: 25 };
const role = { name: 'role', points: 15, maximum: 15 };
const desirable = { name: 'desirable', points: 5, maximum: 10 };
const conditions = { name: 'conditions', points: 5, maximum: 5 };
const all: ScoreGroup[] = [
  technologies,
  experience,
  role,
  desirable,
  conditions,
];

const mainMissing = { name: 'main-technology-missing', limit: 45 };
const aboveHim = { name: 'above-his-experience', limit: 60 };

/** Start, end and whether it is over the limit. */
const partsOf = (bar: ReturnType<typeof scoreBar>) =>
  bar.parts.map(({ start, end, isOver }) => [start, end, isOver]);

describe('scoreBar', () => {
  it('puts one part per group, one after another', () => {
    const bar = scoreBar(all, []);
    expect(partsOf(bar)).toEqual([
      [0, 45, false],
      [45, 70, false],
      [70, 85, false],
      [85, 90, false],
      [90, 95, false],
    ]);
    expect(bar).toMatchObject({ sum: 95, brake: null, otherBrakes: [] });
    expect(bar.parts[0]).toMatchObject({
      label: 'Tecnologías obligatorias',
      points: 45,
    });
  });

  it('scales to 100 when a group is missing', () => {
    const bar = scoreBar([technologies, role], []);
    expect(partsOf(bar)).toEqual([
      [0, 75, false],
      [75, 100, false],
    ]);
    expect(bar.groups).toEqual([
      { label: 'Tecnologías obligatorias', points: 75, maximum: 75 },
      { label: 'Tipo de puesto', points: 25, maximum: 25 },
    ]);
  });

  it('leaves out of the bar a group with 0 points, but not of the list', () => {
    const bar = scoreBar([technologies, { ...role, points: 0 }], []);
    expect(partsOf(bar)).toEqual([[0, 75, false]]);
    expect(bar.groups[1]).toEqual({
      label: 'Tipo de puesto',
      points: 0,
      maximum: 25,
    });
  });

  it('splits the group that crosses the limit, with one label', () => {
    const bar = scoreBar(all, [aboveHim]);
    expect(partsOf(bar)).toEqual([
      [0, 45, false],
      [45, 60, false],
      [60, 70, true],
      [70, 85, true],
      [85, 90, true],
      [90, 95, true],
    ]);
    expect(bar.parts.map(({ label }) => label)).toEqual([
      'Tecnologías obligatorias',
      'Años y nivel',
      '',
      'Tipo de puesto',
      'Deseables',
      'Condiciones',
    ]);
  });

  it('does not split a group that ends at the limit', () => {
    expect(partsOf(scoreBar(all, [mainMissing])).slice(0, 2)).toEqual([
      [0, 45, false],
      [45, 70, true],
    ]);
  });

  it('uses the lowest brake, in any order, and tells the others', () => {
    const bar = scoreBar(all, [aboveHim, mainMissing]);
    expect(bar.brake).toEqual({
      limit: 45,
      text: 'Tope 45: te falta la tecnología principal',
    });
    expect(bar.otherBrakes).toEqual([
      { limit: 60, text: 'Tope 60: piden más experiencia de la que tenés' },
    ]);
  });

  it('tells a brake that the sum does not reach, with nothing over it', () => {
    const bar = scoreBar([{ ...technologies, points: 9 }], [mainMissing]);
    expect(bar.brake?.limit).toBe(45);
    expect(partsOf(bar)).toEqual([[0, 20, false]]);
  });

  it.each([
    ['unpaid-internship', 'Tope 45: es una pasantía sin paga'],
    [
      'internship-pay-unknown',
      'Tope 45: es una pasantía y no aclara si es paga',
    ],
    ['no-technologies', 'Tope 45: el aviso no nombra ninguna tecnología'],
    ['something-new', 'Tope 45'],
    ['constructor', 'Tope 45'],
  ])('writes the brake %s', (name, text) => {
    expect(scoreBar(all, [{ name, limit: 45 }]).brake?.text).toBe(text);
  });

  it('accepts a group that it does not know', () => {
    const bar = scoreBar([{ name: 'new', points: 5, maximum: 10 }], []);
    expect(bar.groups).toEqual([
      { label: 'Otros puntos', points: 50, maximum: 100 },
    ]);
  });

  it('does not break without groups', () => {
    expect(scoreBar([], [])).toMatchObject({ sum: 0, parts: [], groups: [] });
  });

  it('rounds the sum as the API does', () => {
    const half = { name: 'role', points: 22.499999999999996, maximum: 100 };
    expect(scoreBar([half], []).sum).toBe(23);
  });

  it('describes itself in words', () => {
    const bar = scoreBar(
      [technologies, { ...desirable, points: 20 / 3 }],
      [mainMissing],
    );
    expect(bar.description).toBe(
      'Suma 94 de 100. Tecnologías obligatorias: 81,8 de 81,8. ' +
        'Deseables: 12,1 de 18,2. Tope 45: te falta la tecnología principal.',
    );
  });
});
