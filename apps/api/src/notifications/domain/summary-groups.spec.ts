import { describe, expect, it } from 'vitest';
import {
  type AlertTopic,
  type GroupedOpening,
  groupSummary,
} from './summary-groups.js';

/** `daysLeft` is null without a closing day. */
const opening = (
  id: number,
  topic: AlertTopic,
  daysLeft: number | null,
  match: GroupedOpening['match'] = null,
) => ({
  id,
  topic,
  match,
  closes: daysLeft === null ? null : { on: 'invented', daysLeft },
});

const idsOf = (openings: (GroupedOpening & { id: number })[]) =>
  groupSummary(openings).map((group) => [
    group.name,
    ...group.openings.map(({ id }) => id),
  ]);

describe('groupSummary', () => {
  it('has the urgent ones first, then development, QA and data', () => {
    expect(
      idsOf([
        opening(1, 'data', null),
        opening(2, 'qa', 10),
        opening(3, 'development', null),
        opening(4, 'data', 2),
      ]),
    ).toEqual([
      ['closing-soon', 4],
      ['development', 3],
      ['qa', 2],
      ['data', 1],
    ]);
  });

  it('leaves out the groups without openings', () => {
    expect(idsOf([opening(1, 'data', null)])).toEqual([['data', 1]]);
    expect(idsOf([])).toEqual([]);
  });

  it('takes as urgent what closes within 3 days, in that group only', () => {
    expect(
      idsOf([
        opening(1, 'development', 4),
        opening(2, 'development', 3),
        opening(3, 'development', 0),
      ]),
    ).toEqual([
      ['closing-soon', 3, 2],
      ['development', 1],
    ]);
  });

  it('puts first the urgent one that closes first, and keeps the other orders', () => {
    expect(
      idsOf([
        opening(1, 'data', 3),
        opening(2, 'development', 1),
        opening(3, 'data', 1),
        opening(4, 'development', 20),
        opening(5, 'development', 10),
      ]),
    ).toEqual([
      ['closing-soon', 2, 3, 1],
      ['development', 4, 5],
    ]);
  });

  describe('with scores', () => {
    const apply = (score: number) => ({ score, level: 'apply' as const });
    const attempt = (score: number) => ({ score, level: 'try' as const });

    it('goes by level and score after the urgent ones, whatever the topic', () => {
      expect(
        idsOf([
          opening(1, 'development', null),
          opening(2, 'development', null, attempt(55)),
          opening(3, 'data', null, attempt(60)),
          opening(4, 'development', null, apply(80)),
          opening(5, 'data', 20, apply(95)),
          opening(6, 'development', null, apply(80)),
          opening(7, 'development', 1, attempt(50)),
          opening(8, 'data', null),
        ]),
      ).toEqual([
        ['closing-soon', 7],
        ['apply', 5, 4, 6],
        ['try', 3, 2],
        ['without-score', 1, 8],
      ]);
    });

    it('goes by topic only when no opening has a score', () => {
      expect(
        idsOf([
          opening(1, 'development', 1, apply(90)),
          opening(2, 'development', null),
        ]),
      ).toEqual([
        ['closing-soon', 1],
        ['without-score', 2],
      ]);
    });
  });
});
