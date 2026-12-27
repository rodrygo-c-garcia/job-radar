import { describe, expect, it } from 'vitest';
import {
  type StoredVersions,
  type ComparedOpening,
  findMissing,
  lacksWorkplace,
} from './pending-analysis.js';

/** An analysis as "opening profile content", such as "7 p1 c1", "7 p1 c1 damaged"
 * or "7 p1 c1 placeless". */
const made = (text: string): StoredVersions => {
  const [id, profileVersion = '', contentVersion = '', problem] =
    text.split(' ');
  return {
    openingId: Number(id),
    profileVersion,
    contentVersion,
    isReadable: problem !== 'damaged',
    hasWorkplace: problem === undefined,
  };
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

  it('has one whose reading is damaged, as if it was not there', () => {
    expect(missing(opening(7, 'a', '7 p1 a damaged')).unread).toEqual([7]);
    // The current one is another one that nobody can read.
    expect(
      missing(opening(7, 'a', '7 p1 a', '7 p1 b damaged')).reusable,
    ).toEqual([{ id: 7, from: made('7 p1 a') }]);
  });

  describe('made before the place was read', () => {
    it('is asked again', () => {
      expect(missing(opening(7, 'a', '7 p1 a placeless')).unread).toEqual([7]);
      expect(missing(opening(7, 'a', '7 p1 a'))).toEqual(NOTHING);
    });

    it('is asked once for twins, although one took it from the other', () => {
      const other = opening(9, 'b', '9 p1 b placeless');
      expect(
        missing(other, opening(7, 'a', '7 p1 a placeless')).unread,
      ).toEqual([9, 7]);
      // The app stopped after it saved the first one.
      expect(missing(other, opening(7, 'a', '7 p1 a'))).toEqual({
        reusable: [{ id: 9, from: made('7 p1 a') }],
        unread: [],
      });
    });

    it('is known apart from a damaged one, and from one of before a change', () => {
      const isAskedAgain = (contentVersion: string, analysis: string) =>
        lacksWorkplace(opening(7, contentVersion, analysis), 'p1');
      expect(isAskedAgain('a', '7 p1 a placeless')).toBe(true);
      expect(isAskedAgain('a', '7 p1 a')).toBe(false);
      expect(isAskedAgain('a', '7 p1 a damaged')).toBe(false);
      expect(isAskedAgain('b', '7 p1 a placeless')).toBe(false);
      expect(isAskedAgain('a', '7 p0 a placeless')).toBe(false);
    });
  });

  describe('with twins', () => {
    it('uses the reading of one when the other is damaged', () => {
      expect(
        missing(opening(9, 'b', '9 p1 b damaged'), opening(7, 'a', '7 p1 a')),
      ).toEqual({ reusable: [{ id: 9, from: made('7 p1 a') }], unread: [] });
      expect(
        missing(opening(9, 'b'), opening(7, 'a', '7 p1 a damaged')).unread,
      ).toEqual([9, 7]);
    });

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
