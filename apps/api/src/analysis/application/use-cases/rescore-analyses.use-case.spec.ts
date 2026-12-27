import { expect, it, vi } from 'vitest';
import type { StoredOpening } from '../../../openings/application/ports/opening-reader.port.js';
import type { Analysis } from '../../domain/analysis.js';
import type { MatchScore } from '../../domain/match-score.js';
import { SCORE_RULES } from '../../domain/score-rules.js';
import type { AnalysisRepository } from '../ports/analysis-repository.port.js';
import { RescoreAnalysesUseCase } from './rescore-analyses.use-case.js';

const opening = (id: number, location: string) =>
  ({
    id,
    title: 'Desarrollador Java',
    location,
    country: 'BO',
    description: 'Texto inventado.',
  }) as StoredOpening;

const analysisOf = (openingId: number): Analysis => ({
  openingId,
  profileVersion: 'p',
  contentVersion: 'c',
  model: 'some-model',
  yearsOfExperience: 3,
  reading: {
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
    level: 'unknown',
    yearsRequired: null,
    isPaid: null,
    workplace: { mode: 'on-site', fromBolivia: 'yes', evidence: 'Oficina' },
    reason: '',
    warnings: [],
    cvHighlights: [],
    bestCase: null,
  },
  score: 1,
  level: 'low',
  rulesVersion: 1,
  analyzedAt: new Date('2026-03-10T11:00:00Z'),
});

it('asks for the openings of a page together, and scores each with its own', async () => {
  const scored: MatchScore[][] = [];
  const rescore: AnalysisRepository['rescore'] = async (version, score) => {
    expect(version).toBe(SCORE_RULES.version);
    scored.push(await score([1, 2, 1, 9].map(analysisOf)));
    scored.push(await score([analysisOf(3)]));
    return { rescored: 5, changed: 5 };
  };
  const execute = vi.fn((ids: readonly number[]) =>
    Promise.resolve(
      // In any order, and without the one that nobody has.
      [opening(3, 'Warnes'), opening(2, 'La Paz'), opening(1, 'Cochabamba')]
        // As the database does.
        .filter(({ id }) => ids.includes(id)),
    ),
  );

  const result = await new RescoreAnalysesUseCase(
    { rescore },
    { execute },
  ).execute();
  expect(result).toEqual({ rescored: 5, changed: 5 });
  expect(execute.mock.calls).toEqual([[[1, 2, 1, 9]], [[3]]]);
  expect(scored.map((page) => page.map(({ score }) => score))).toEqual([
    [100, 45, 100, 100],
    [100],
  ]);
});
