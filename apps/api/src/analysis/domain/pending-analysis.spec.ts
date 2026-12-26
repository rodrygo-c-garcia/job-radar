import { describe, expect, it } from 'vitest';
import {
  type AnalysisVersions,
  type ComparedOpening,
  findMissing,
} from './pending-analysis.js';

/** An analysis as "opening profile content", such as "7 p1 c1". */
const made = (text: string): AnalysisVersions => {
  const [id, profileVersion = '', contentVersion = ''] = text.split(' ');
  return { openingId: Number(id), profileVersion, contentVersion };
};

/** With its analyses, the oldest first. */
const opening = (
  id: number,
  contentVersion: string,
  ...analyses: string[]
): ComparedOpening => ({ id, contentVersion, analyses: analyses.map(made) });

/** What is missing for the profile p1. */
function missing(...job: ComparedOpening[]) {
  const { reusable, unread } = findMissing(job, 'p1');
  return {
    reusable: reusable.map(({ opening: { id }, from }) => ({ id, from })),
    unread: unread.map(({ id }) => id),
  };
}

const NOTHING = { reusable: [], unread: [] };

describe('findMissing', () => {
  it('has an opening that was never read', () => {
    expect(missing(opening(7, 'a'))).toEqual({ reusable: [], unread: [7] });
  });

  it('has nothing when it was read with this profile and content', () => {
    expect(missing(opening(7, 'a', '7 p1 a'))).toEqual(NOTHING);
    expect(missing(opening(7, 'a', '7 p0 a', '7 p1 a'))).toEqual(NOTHING);
  });

  it('has an opening read with another profile, or edited since then', () => {
    expect(missing(opening(7, 'a', '7 p0 a')).unread).toEqual([7]);
    expect(missing(opening(7, 'b', '7 p1 a')).unread).toEqual([7]);
  });

  it('uses again the reading of a profile or a content that came back', () => {
    for (const later of ['7 p2 a', '7 p1 b']) {
      expect(missing(opening(7, 'a', '7 p1 a', later))).toEqual({
        reusable: [{ id: 7, from: made('7 p1 a') }],
        unread: [],
      });
    }
  });

  describe('with twins', () => {
    it('has them together when none was read', () => {
      expect(missing(opening(9, 'b'), opening(7, 'a')).unread).toEqual([9, 7]);
      // Nor with this profile.
      expect(
        missing(opening(9, 'b', '9 p0 b'), opening(7, 'a', '7 p0 a')),
      ).toEqual({ reusable: [], unread: [9, 7] });
    });

    it('gives the reading of one to another that arrived later', () => {
      const read = opening(7, 'a', '7 p1 a');
      const expected = {
        reusable: [{ id: 9, from: made('7 p1 a') }],
        unread: [],
      };
      expect(missing(opening(9, 'b'), read)).toEqual(expected);
      expect(missing(opening(9, 'b', '9 p0 b'), read)).toEqual(expected);
    });

    it('reads again only the one that was edited', () => {
      expect(
        missing(opening(9, 'new', '9 p1 b'), opening(7, 'a', '7 p1 a')),
      ).toEqual({ reusable: [], unread: [9] });
    });

    it('does not give a reading of a content that changed', () => {
      expect(
        missing(opening(9, 'b'), opening(7, 'new', '7 p1 a')).unread,
      ).toEqual([9, 7]);
    });
  });
});
