import { describe, expect, it } from 'vitest';
import { SCORE_RULES as API_RULES } from '../../../../../api/src/analysis/domain/score-rules';
import { SCORE_RULES } from './score-rules';

describe('SCORE_RULES', () => {
  it('has the numbers of the API', () => {
    const { weights, statuses, minimums, brakes, yearsShort } = API_RULES;
    expect(SCORE_RULES).toEqual({
      weights,
      partial: statuses.partial,
      minimums,
      brakes,
      yearsShort,
    });
  });

  it('is about the rules that the help explains', () => {
    // What the help says without a number.
    expect(API_RULES.statuses).toMatchObject({ met: 1, missing: 0 });
    expect(API_RULES.roles).toMatchObject({ backend: 1, fullstack: 1 });
  });
});
