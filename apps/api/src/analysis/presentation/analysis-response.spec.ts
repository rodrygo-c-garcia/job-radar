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

it('says when each other posting of the job was published, if it is known', () => {
  const twin = (openingId: number, postedAt: Date | null) => ({
    openingId,
    sourceId: 'source:b',
    url: `https://example.com/${openingId}`,
    postedAt,
  });
  const twins = [twin(2, new Date('2026-02-01T12:00:00Z')), twin(3, null)];
  const sameJob = [
    { ...twins[0], postedAt: '2026-02-01T12:00:00.000Z' },
    twins[1],
  ];
  const job = { ...explained, sameJob: twins };
  expect(toItem(job).sameJob).toStrictEqual(sameJob);
  expect(toDetail(job).sameJob).toStrictEqual(sameJob);
  // Its own is the one of its site, although another one is older.
  expect(toItem(job).opening.postedAt).toBe('2026-03-01T12:00:00.000Z');
});

it.each([
  [{}, { country: 'BO', countries: ['BO'], region: null }],
  [
    { country: 'MX', location: 'Mexico / Remote', remote: true },
    { country: 'MX', countries: ['MX'], region: null },
  ],
  [
    { country: 'CL', remote: true, location: '', acceptedFrom: ['PE', 'CL'] },
    { country: 'CL', countries: ['CL', 'PE'], region: 'latam' },
  ],
  [
    { country: 'CL', remote: true, location: '', acceptedFrom: ['latam'] },
    { country: 'CL', countries: ['CL'], region: 'latam' },
  ],
  [
    { country: 'US', remote: true, location: '', acceptedFrom: ['US', 'CA'] },
    { country: 'US', countries: ['CA', 'US'], region: null },
  ],
  // The one of the job, and a city of the one of its company is not his.
  [
    {
      country: 'CL',
      remote: true,
      location: 'Santa Cruz',
      acceptedFrom: ['BO'],
    },
    { country: 'BO', countries: ['BO'], region: null, acceptedCities: [] },
  ],
])('says of %j its countries and its region %j', (changes, expected) => {
  const job = { ...explained, opening: { ...explained.opening, ...changes } };
  expect(toItem(job)).toMatchObject({ opening: expected });
  expect(toDetail(job)).toMatchObject({ opening: expected });
});

it.each([
  [undefined, 'unknown'],
  [['latam'], 'yes'],
  [['CL', 'BO'], 'yes'],
  [['CL'], 'no'],
])(
  'says whether its source, with %j, accepts Bolivia: %s',
  (acceptedFrom, acceptsBolivia) => {
    const job = {
      ...explained,
      opening: { ...explained.opening, acceptedFrom },
    };
    expect(toItem(job)).toMatchObject({ opening: { acceptsBolivia } });
    expect(toDetail(job)).toMatchObject({ opening: { acceptsBolivia } });
  },
);
