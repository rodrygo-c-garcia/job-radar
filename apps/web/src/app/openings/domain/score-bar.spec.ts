import { describe, expect, it } from 'vitest';
import type { ScoreGroup } from './explanation';
import type { Brake, Workplace } from './opening';
import { scoreBar as barOf } from './score-bar';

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

/** Of a job that does not say how it is done. */
const scoreBar = (
  groups: readonly ScoreGroup[],
  brakes: readonly Brake[],
  workplace: Workplace | null = null,
) =>
  barOf(groups, brakes, {
    location: 'LA PAZ',
    workplace,
    acceptsBolivia: 'unknown',
  });

const mainMissing = { name: 'main-technology-missing', limit: 45 };
const aboveHim = { name: 'above-his-experience', limit: 60 };

/** Start, end and whether it is over the limit. */
const partsOf = (bar: ReturnType<typeof scoreBar>) =>
  bar.parts.map(({ start, end, isOver }) => [start, end, isOver]);

/** The whole points and maximum of each group. */
const wholeOf = (bar: ReturnType<typeof scoreBar>) =>
  bar.groups.map(({ points, maximum }) => [points, maximum]);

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
    expect(bar.groups[0]).toEqual({
      name: 'technologies',
      label: 'Tecnologías obligatorias',
      meaning: 'Las que el aviso exige sí o sí',
      result: 'Cumplís todo',
      points: 45,
      maximum: 45,
    });
    expect(bar.leftOut).toBeNull();
  });

  it('scales to 100 when a group is missing', () => {
    const bar = scoreBar([technologies, role], []);
    expect(partsOf(bar)).toEqual([
      [0, 75, false],
      [75, 100, false],
    ]);
    expect(wholeOf(bar)).toEqual([
      [75, 75],
      [25, 25],
    ]);
  });

  it('leaves out of the bar a group with 0 points, but not of the list', () => {
    const bar = scoreBar([technologies, { ...role, points: 0 }], []);
    expect(partsOf(bar)).toEqual([[0, 75, false]]);
    expect(bar.groups[1]).toMatchObject({
      label: 'Tipo de puesto',
      result: 'No cumplís',
      points: 0,
      maximum: 25,
    });
  });

  it('splits the group that crosses the limit', () => {
    const bar = scoreBar(all, [aboveHim]);
    expect(partsOf(bar)).toEqual([
      [0, 45, false],
      [45, 60, false],
      [60, 70, true],
      [70, 85, true],
      [85, 90, true],
      [90, 95, true],
    ]);
    expect(bar.parts.map(({ group }) => group)).toEqual([0, 1, 1, 2, 3, 4]);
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

  it('has the words of the posting only for the brake of the place', () => {
    const notFromHere = { name: 'not-from-here', limit: 45 };
    const workplace = {
      mode: 'hybrid',
      fromBolivia: 'yes',
      evidence: '3 días en la oficina',
    };
    const bar = scoreBar(all, [mainMissing, notFromHere], workplace);
    expect(bar.otherBrakes[0]?.text).toBe(
      'Tope 45: pide ir a la oficina en La Paz',
    );
    expect(bar.placeQuote).toBe('3 días en la oficina');
    expect(scoreBar(all, [mainMissing], workplace).placeQuote).toBe('');
  });

  it('accepts a group that it does not know', () => {
    const bar = scoreBar([{ name: 'new', points: 5, maximum: 10 }], []);
    expect(bar.groups).toEqual([
      {
        name: 'new',
        label: 'Otros puntos',
        meaning: '',
        result: 'Cumplís una parte',
        points: 50,
        maximum: 100,
      },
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
      'Suma 94 de 100. Tecnologías obligatorias: 82 de 82 puntos. ' +
        'Deseables: 12 de 18 puntos. ' +
        'Tope 45: te falta la tecnología principal.',
    );
  });

  describe('result', () => {
    it.each([
      [10, 'Cumplís todo'],
      [9.9, 'Cumplís la mayoría'],
      [5.1, 'Cumplís la mayoría'],
      [5, 'Cumplís una parte'],
      [0.1, 'Cumplís una parte'],
      [0, 'No cumplís'],
    ])('%s of 10 is "%s"', (points, result) => {
      const [group] = scoreBar([{ ...desirable, points }], []).groups;
      expect(group?.result).toBe(result);
    });
  });

  describe('whole points', () => {
    it('add up to the score and to 100', () => {
      // The posting of the user: it does not say years.
      const bar = scoreBar(
        [technologies, role, { ...desirable, points: 7 }, conditions],
        [],
      );
      expect(bar.sum).toBe(96);
      expect(wholeOf(bar)).toEqual([
        [60, 60],
        [20, 20],
        [9, 13],
        [7, 7],
      ]);
    });

    it('share out what the rounding leaves', () => {
      const thirds = [1, 2, 3].map((id) => ({
        name: `${id}`,
        points: 1,
        maximum: 1,
      }));
      const maximums = wholeOf(scoreBar(thirds, [])).map(([, max]) => max);
      expect(maximums.reduce<number>((sum, one) => sum + (one ?? 0), 0)).toBe(
        100,
      );
    });

    it('never contradict the result', () => {
      const bar = scoreBar(
        [
          { ...technologies, points: 44.9 },
          { ...desirable, points: 0.1 },
          { ...conditions, points: 0 },
        ],
        [],
      );
      const [first, second, third] = wholeOf(bar);
      expect(first![0]).toBeLessThan(first![1]!);
      expect(second![0]).toBeGreaterThan(0);
      expect(third![0]).toBe(0);
    });
  });

  describe('leftOut', () => {
    const without = (...names: string[]) =>
      scoreBar(
        all.filter(({ name }) => !names.includes(name)),
        [],
      ).leftOut;
    const REST = ', así que esos puntos se repartieron entre los demás.';

    it('names what the posting does not say', () => {
      expect(without('experience')).toBe(
        `Este aviso no dice cuántos años piden${REST}`,
      );
      expect(without('technologies')).toBe(
        `Este aviso no exige ninguna tecnología${REST}`,
      );
      expect(without('experience', 'desirable')).toBe(
        `Este aviso no dice cuántos años piden ni nombra cosas deseables${REST}`,
      );
      expect(without('experience', 'desirable', 'conditions')).toBe(
        'Este aviso no dice cuántos años piden, no nombra cosas deseables ' +
          `ni pide otras condiciones${REST}`,
      );
    });

    it('says nothing without groups', () => {
      expect(scoreBar([], []).leftOut).toBeNull();
    });
  });
});
