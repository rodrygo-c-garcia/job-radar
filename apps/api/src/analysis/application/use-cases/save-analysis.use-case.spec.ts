import { describe, expect, it } from 'vitest';
import type { JobReading } from '../../domain/job-reading.js';
import type { Analysis } from '../../domain/analysis.js';
import { SaveAnalysisUseCase } from './save-analysis.use-case.js';

const NOW = new Date('2026-03-10T12:00:00Z');

const opening = {
  id: 7,
  title: 'Desarrollador Java',
  company: 'Empresa Inventada',
  location: 'Cochabamba',
  country: 'BO',
  remote: false,
  description: 'Texto inventado.',
};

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
  reason: 'Pide más años de los que tiene.',
  warnings: [],
  cvHighlights: ['Java'],
  bestCase: null,
};

describe('SaveAnalysisUseCase', () => {
  it('saves the reading with its score, its versions and its time', async () => {
    const saved: Analysis[] = [];
    const useCase = new SaveAnalysisUseCase(
      {
        save: (analysis) => {
          saved.push(analysis);
          return Promise.resolve();
        },
      },
      () => NOW,
    );
    const expected: Analysis = {
      openingId: 7,
      profileVersion: 'abc123',
      // SHA-256 of an exact text, so the stored versions stay valid.
      contentVersion:
        '6d4d15699513eed88678fea477d89983b16d5f85170d6e827e496a6824f29ab7',
      model: 'some-model',
      yearsOfExperience: 3,
      reading,
      // 2 years short: the brake of the rules acts.
      score: 60,
      level: 'try',
      rulesVersion: 3,
      analyzedAt: NOW,
    };

    const result = await useCase.execute({
      opening,
      profile: { version: 'abc123', profile: { yearsOfExperience: 3 } },
      model: 'some-model',
      reading,
    });
    expect(result).toEqual(expected);
    expect(saved).toEqual([expected]);
  });

  it.each([
    ['Cochabamba', 60],
    // The town of his department is one of his cities too.
    ['WARNES', 60],
    ['LA PAZ', 45],
  ])('scores an office in %s with %d', async (location, score) => {
    const { save } = { save: () => Promise.resolve() };
    const analysis = await new SaveAnalysisUseCase({ save }, () => NOW).execute(
      {
        opening: { ...opening, location },
        profile: { version: 'abc123', profile: { yearsOfExperience: 3 } },
        model: 'some-model',
        reading: {
          ...reading,
          workplace: {
            mode: 'hybrid',
            fromBolivia: 'yes',
            evidence: '3 días en la oficina',
          },
        },
      },
    );
    expect(analysis.score).toBe(score);
  });

  it.each([
    [['latam'], 'remote', 60],
    [['BO', 'PE'], 'remote', 60],
    [['PE'], 'remote', 45],
    [undefined, 'remote', 45],
    // An office in another city is far, whoever the source accepts.
    [['latam'], 'hybrid', 45],
  ] as const)(
    'when the AI says no and the source accepts %j, scores a %s one with %d',
    async (acceptedFrom, mode, score) => {
      const place = { country: 'CL', location: 'Remote', remote: true };
      const workplace = {
        mode,
        fromBolivia: 'no',
        evidence: 'Clientes de Chile',
      } as const;
      const analysis = await new SaveAnalysisUseCase(
        { save: () => Promise.resolve() },
        () => NOW,
      ).execute({
        opening: {
          ...opening,
          ...place,
          acceptedFrom: acceptedFrom && [...acceptedFrom],
        },
        profile: { version: 'abc123', profile: { yearsOfExperience: 3 } },
        model: 'some-model',
        reading: { ...reading, workplace },
      });
      expect(analysis.score).toBe(score);
      // What the AI said stays, to see it next to the source.
      expect(analysis.reading.workplace).toEqual(workplace);
    },
  );
});
