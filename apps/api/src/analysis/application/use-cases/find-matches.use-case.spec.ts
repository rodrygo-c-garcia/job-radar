import { describe, expect, it } from 'vitest';
import type { StoredOpening } from '../../../openings/application/ports/opening-reader.port.js';
import type { Analysis } from '../../domain/analysis.js';
import type { JobReading } from '../../domain/job-reading.js';
import { contentVersionOf } from '../content-version.js';
import type { StoredAttempt } from '../ports/attempt-history.port.js';
import { FindMatchesUseCase } from './find-matches.use-case.js';

const FIRST = new Date('2026-03-10T11:01:00Z');
const NOW = new Date('2026-03-10T12:00:00Z');
const SECOND = new Date('2026-03-10T11:02:00Z');
const NEW = { version: 'new', model: 'some-model' };

const stored = (id: number): StoredOpening => ({
  id,
  sourceId: 'source:a',
  externalId: `${id}`,
  title: `Desarrollador ${id}`,
  company: 'Empresa Inventada',
  location: 'Cochabamba',
  country: 'BO',
  remote: false,
  description: 'Texto inventado.',
  postedAt: FIRST,
  closesAt: null,
  url: `https://example.com/${id}`,
  topic: 'development',
  acceptedPlace: true,
  firstSeenAt: FIRST,
  closedAt: null,
});

const reading: JobReading = {
  requirements: [
    {
      text: 'Java',
      kind: 'technology',
      importance: 'required',
      isMain: true,
      status: 'met',
      evidence: 'Java en Empresa Inventada',
    },
  ],
  role: 'backend',
  level: 'senior',
  yearsRequired: 5,
  isPaid: null,
  workplace: {
    mode: 'unknown',
    fromBolivia: 'unknown',
    evidence: '',
  },
  reason: 'Pide más años de los que tenés.',
  warnings: ['Pide viajar'],
  cvHighlights: ['Java'],
  bestCase: null,
};

const versionOf = (id: number) => contentVersionOf(stored(id));

function analysisOf(openingId: number, changes: Partial<Analysis> = {}) {
  return {
    openingId,
    profileVersion: 'new',
    contentVersion: versionOf(openingId),
    model: 'some-model',
    yearsOfExperience: 3,
    reading,
    score: 60,
    level: 'try',
    rulesVersion: 1,
    analyzedAt: FIRST,
    ...changes,
  } satisfies Analysis;
}

const attemptOf = (
  openingId: number,
  attemptedAt: Date,
  contentVersion = versionOf(openingId),
): StoredAttempt => ({
  openingId,
  profileVersion: 'new',
  contentVersion,
  result: 'temporary',
  attemptedAt,
});

function find(
  ids: number[],
  {
    analyses = [],
    attempts = [],
    reader = NEW,
  }: {
    analyses?: Analysis[];
    attempts?: StoredAttempt[];
    reader?: typeof NEW | null;
  } = {},
) {
  return new FindMatchesUseCase(
    { findCurrentOf: () => Promise.resolve(analyses) },
    { execute: () => Promise.resolve(ids.map(stored)) },
    {
      find: (_ids, version, model) => {
        expect({ version, model }).toEqual(NEW);
        return Promise.resolve(attempts);
      },
    },
    reader,
    () => NOW,
  ).execute(ids);
}

describe('FindMatchesUseCase', () => {
  it('has the score of each opening and what explains it', async () => {
    expect(await find([1, 2], { analyses: [analysisOf(1)] })).toEqual({
      isOn: true,
      openings: [
        {
          openingId: 1,
          match: {
            score: 60,
            level: 'try',
            brakes: ['above-his-experience'],
            requirements: reading.requirements,
            jobLevel: 'senior',
            yearsRequired: 5,
            yearsOfExperience: 3,
            reason: 'Pide más años de los que tenés.',
            warnings: ['Pide viajar'],
            workplace: reading.workplace,
          },
          isUpToDate: true,
          triedAt: null,
          hasRequestsLeft: true,
        },
        {
          openingId: 2,
          match: null,
          isUpToDate: false,
          triedAt: null,
          hasRequestsLeft: true,
        },
      ],
    });
  });

  it('scores with the current rules, so the brakes explain the score', async () => {
    const old = analysisOf(1, { score: 95, level: 'apply', rulesVersion: 0 });
    const { openings } = await find([1], { analyses: [old] });
    expect(openings[0]?.match).toMatchObject({ score: 60, level: 'try' });
  });

  it.each([
    ['of another profile', { profileVersion: 'old' }],
    ['of another content', { contentVersion: 'old' }],
  ])('says that an analysis %s is outdated', async (_, changes) => {
    const { openings } = await find([1], {
      analyses: [analysisOf(1, changes)],
    });
    expect(openings[0]).toMatchObject({
      match: { score: 60 },
      isUpToDate: false,
    });
  });

  it('says since when the AI was asked for the current content', async () => {
    const attempts = [
      attemptOf(1, SECOND),
      attemptOf(1, FIRST),
      attemptOf(1, new Date(0), 'old'),
      attemptOf(2, new Date(0), 'old'),
    ];
    const { openings } = await find([1, 2], { attempts });
    expect(openings.map(({ triedAt }) => triedAt)).toEqual([FIRST, null]);
  });

  it('says whether the AI can still be asked for the current content', async () => {
    const times = (count: number, change: Partial<StoredAttempt>) =>
      Array.from({ length: count }, () => ({
        ...attemptOf(1, FIRST),
        ...change,
      }));
    const left = async (attempts: StoredAttempt[]) =>
      (await find([1], { attempts })).openings[0]?.hasRequestsLeft;

    expect(await left([])).toBe(true);
    expect(await left(times(3, { result: 'invalid' }))).toBe(true);
    expect(await left(times(4, { result: 'invalid' }))).toBe(false);
    expect(await left(times(1, { result: 'refused' }))).toBe(false);
    // They are not of the opening, or not of its text of now.
    expect(await left(times(9, { result: 'temporary' }))).toBe(true);
    expect(await left(times(9, { result: 'settings' }))).toBe(true);
    const ofOld = { result: 'refused', contentVersion: 'old' } as const;
    expect(await left(times(1, ofOld))).toBe(true);
  });

  describe('when the analysis is off', () => {
    it('says it, and still has the stored analyses, of any profile', async () => {
      const found = await find([1, 2, 3], {
        analyses: [
          analysisOf(1, { profileVersion: 'old' }),
          analysisOf(2, { contentVersion: 'old' }),
        ],
        reader: null,
      });
      expect(found.isOn).toBe(false);
      expect(found.openings.some((one) => one.hasRequestsLeft)).toBe(false);
      expect(
        found.openings.map(({ isUpToDate, triedAt }) => [isUpToDate, triedAt]),
      ).toEqual([
        [true, null],
        [false, null],
        [false, null],
      ]);
    });
  });
});
