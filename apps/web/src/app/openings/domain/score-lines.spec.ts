import { describe, expect, it } from 'vitest';
import { linePath, sharedLines, tapeY } from './score-lines';

describe('sharedLines', () => {
  it('gives one line to the equal scores that are together', () => {
    const rows = [100, 100, 95, 45, 45, 45].map((score, id) => ({ id, score }));
    expect(sharedLines(rows)).toEqual([
      { score: 100, ids: [0, 1] },
      { score: 95, ids: [2] },
      { score: 45, ids: [3, 4, 5] },
    ]);
  });

  it('does not join equal scores with another one between them', () => {
    const rows = [45, 50, 45].map((score, id) => ({ id, score }));
    expect(sharedLines(rows).map(({ ids }) => ids)).toEqual([[0], [1], [2]]);
  });

  it('gives no line to a row without a score', () => {
    expect(sharedLines([{ id: 1, score: null }])).toEqual([]);
    expect(sharedLines([{ id: 1, score: 0 }])).toEqual([
      { score: 0, ids: [1] },
    ]);
  });
});

describe('tapeY', () => {
  it('has 100 at the top and 0 at the bottom, inside the margins', () => {
    expect(tapeY(100, 1040)).toBe(20);
    expect(tapeY(50, 1040)).toBe(520);
    expect(tapeY(0, 1040)).toBe(1020);
  });
});

describe('linePath', () => {
  it('ends in the middle of its row', () => {
    const path = linePath(100, [{ top: 40, height: 60 }], 100);
    expect(path).toBe('M0 100C50 100 50 70 100 70');
  });

  it('ends in a bracket along its rows', () => {
    const rows = [
      { top: 100, height: 60 },
      { top: 160, height: 80 },
    ];
    // The bracket goes from 110 to 230, and the line enters by its middle.
    expect(linePath(0, rows, 100)).toBe(
      'M0 0C44 0 44 170 88 170M100 110H88V230H100',
    );
  });

  it('enters the bracket straight when the score is in front of it', () => {
    const rows = [
      { top: 100, height: 60 },
      { top: 160, height: 80 },
    ];
    expect(linePath(150, rows, 100)).toBe(
      'M0 150C44 150 44 150 88 150M100 110H88V230H100',
    );
  });
});
