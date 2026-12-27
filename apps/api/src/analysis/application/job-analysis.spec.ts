import { describe, expect, it } from 'vitest';
import type { Analysis } from '../domain/analysis.js';
import { contentVersionOf } from './content-version.js';
import { chooseAnalysis } from './job-analysis.js';

const contentOf = (id: number) => ({
  title: `Desarrollador ${id}`,
  company: 'Empresa Inventada',
  location: 'Cochabamba',
  remote: false,
  description: 'Texto inventado.',
});

const analysisOf = (openingId: number, isOfNow: boolean, minute = 0) => {
  const analysis: Analysis = {
    openingId,
    profileVersion: 'p',
    contentVersion: isOfNow ? contentVersionOf(contentOf(openingId)) : 'old',
    model: 'some-model',
    yearsOfExperience: 3,
    reading: {
      requirements: [],
      role: 'backend',
      level: 'unknown',
      yearsRequired: null,
      isPaid: null,
      workplace: null,
      reason: '',
      warnings: [],
      cvHighlights: [],
      bestCase: null,
    },
    score: 80,
    level: 'apply',
    rulesVersion: 1,
    analyzedAt: new Date(Date.UTC(2026, 2, 10, 11, minute)),
  };
  return { openingId, score: 80, level: 'apply' as const, analysis };
};
const damaged = (openingId: number) => ({
  ...analysisOf(openingId, true),
  analysis: null,
});

describe('chooseAnalysis', () => {
  const choose = (
    ...found: (ReturnType<typeof analysisOf> | ReturnType<typeof damaged>)[]
  ) =>
    chooseAnalysis(
      [1, 2, 3],
      new Map(found.map((one) => [one.openingId, one])),
      new Map([1, 2, 3].map((id) => [id, contentOf(id)])),
    );

  it('takes the first one of the present content', () => {
    const [one, two] = [analysisOf(1, true), analysisOf(2, true, 5)];
    expect(choose(two, one)).toBe(one);
  });

  it('prefers it to an old one, although that one goes first', () => {
    const fresh = analysisOf(3, true);
    expect(choose(analysisOf(1, false, 5), analysisOf(2, false), fresh)).toBe(
      fresh,
    );
  });

  it('takes the latest one when all are old', () => {
    const latest = analysisOf(2, false, 5);
    expect(choose(analysisOf(1, false), latest, analysisOf(3, false, 1))).toBe(
      latest,
    );
  });

  it('takes a damaged one only when nothing can be read', () => {
    const old = analysisOf(2, false);
    expect(choose(damaged(1), old)).toBe(old);
    const first = damaged(1);
    expect(choose(first, damaged(2))).toBe(first);
    expect(choose()).toBeUndefined();
  });
});
