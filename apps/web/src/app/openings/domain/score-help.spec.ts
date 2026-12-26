import { describe, expect, it } from 'vitest';
import { SCORE_RULES } from '../../shared/domain/score-rules';
import { exampleOf, markedScore, zones } from './score-help';

describe('zones', () => {
  it('cover the scale from 0 to 100, without a hole', () => {
    expect(zones().map(({ level, from, to }) => [level, from, to])).toEqual([
      ['low', 0, 49],
      ['try', 50, 74],
      ['apply', 75, 100],
    ]);
  });
});

describe('markedScore', () => {
  it.each([
    [0, 'low'],
    [49, 'low'],
    [50, 'try'],
    [60, 'try'],
    [74, 'try'],
    [75, 'apply'],
    [100, 'apply'],
  ])('puts %s in the zone %s', (score, level) => {
    expect(markedScore(score)).toEqual({ score, level });
  });

  it('marks nothing when the help is not about a job', () => {
    expect(markedScore(null)).toBeNull();
  });
});

describe('exampleOf', () => {
  it('goes from its parts to the total and the limit', () => {
    const { parts, sum, limit } = exampleOf();
    expect(parts.map(({ name, points }) => [name, points])).toEqual([
      ['technologies', 45],
      ['experience', 15],
      ['role', 15],
      ['desirable', 5],
      ['conditions', 5],
    ]);
    expect(sum).toBe(85);
    expect(limit).toBe(SCORE_RULES.brakes['above-his-experience']);
    // Otherwise it would not show what a limit does.
    expect(sum).toBeGreaterThan(limit);
  });
});
