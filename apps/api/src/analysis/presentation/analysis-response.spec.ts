import { expect, it } from 'vitest';
import type { ExplainedAnalysis } from '../application/use-cases/get-analysis.use-case.js';
import { toDetail, toItem } from './analysis-response.js';

const explained: ExplainedAnalysis = {
  analysis: {
    openingId: 1,
    profileVersion: 'a profile',
    contentVersion: 'a content',
    model: 'some-model',
    yearsOfExperience: 2,
    reading: {
      requirements: [],
      role: 'backend',
      level: 'unknown',
      yearsRequired: null,
      isPaid: null,
      warnings: [],
      cvHighlights: [],
      bestCase: null,
      reason: 'Pide lo que ya usa.',
      workplace: null,
    },
    score: 80,
    level: 'apply',
    rulesVersion: 1,
    analyzedAt: new Date('2026-03-10T11:00:00Z'),
  },
  match: {
    score: 80,
    scoreBeforeBrakes: 80,
    level: 'apply',
    brakes: [],
    groups: [],
    rulesVersion: 2,
  },
  opening: {
    id: 1,
    sourceId: 'source:a',
    externalId: '1',
    title: 'DESARROLLADOR DE SOFTWARE',
    company: 'Empresa Inventada',
    location: 'Quillacollo',
    country: 'BO',
    remote: false,
    url: 'https://example.com/1',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    topic: 'development',
    acceptedPlace: true,
    firstSeenAt: new Date('2026-03-10T11:00:00Z'),
    closedAt: null,
  },
  mark: { status: 'new', reason: null, changedAt: null },
  sameJob: [],
  isProfileOutdated: false,
  isContentOutdated: false,
  bestCaseUrl: null,
};

it('says the main city of a town, in the list and in the detail', () => {
  const opening = { location: 'Quillacollo', acceptedCities: ['Cochabamba'] };
  expect(toItem(explained)).toMatchObject({ opening });
  expect(toDetail(explained)).toMatchObject({ opening });
});

it('says when it was published, or that it is not known, and when it was found', () => {
  const firstSeenAt = '2026-03-10T11:00:00.000Z';
  expect(toItem(explained).opening).toMatchObject({
    postedAt: '2026-03-01T12:00:00.000Z',
    firstSeenAt,
  });
  const undated: ExplainedAnalysis = {
    ...explained,
    opening: { ...explained.opening, postedAt: null },
  };
  const opening = { postedAt: null, firstSeenAt };
  expect(toItem(undated)).toMatchObject({ opening });
  expect(toDetail(undated)).toMatchObject({ opening });
});
