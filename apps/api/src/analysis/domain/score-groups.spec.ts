import { describe, expect, it } from 'vitest';
import type {
  JobLevel,
  JobReading,
  JobRequirement,
  JobRole,
  RequirementStatus,
} from './job-reading.js';
import { groupPoints, scoreOf, type ScoreGroup } from './score-groups.js';

const YEARS = 3;

function requirement(changes: Partial<JobRequirement> = {}): JobRequirement {
  return {
    text: 'Java',
    kind: 'technology',
    importance: 'required',
    isMain: false,
    status: 'met',
    evidence: '',
    ...changes,
  };
}

function reading(changes: Partial<JobReading> = {}): JobReading {
  return {
    requirements: [],
    role: 'backend',
    level: 'unknown',
    yearsRequired: null,
    isPaid: null,
    workplace: {
      mode: 'unknown',
      fromBolivia: 'unknown',
      evidence: '',
    },
    reason: '',
    warnings: [],
    cvHighlights: [],
    bestCase: null,
    ...changes,
  };
}

/** One group of a job. Undefined when the job does not mention it. */
function groupOf(
  name: ScoreGroup['name'],
  changes: Partial<JobReading>,
  years = YEARS,
): ScoreGroup | undefined {
  return groupPoints(reading(changes), years).find(
    (group) => group.name === name,
  );
}

describe('groupPoints', () => {
  it('gives each group its maximum when the job is a full match', () => {
    const requirements = [
      requirement(),
      requirement({ importance: 'desirable' }),
      requirement({ kind: 'education' }),
    ];
    expect(
      groupPoints(reading({ requirements, level: 'semi-senior' }), YEARS),
    ).toEqual([
      { name: 'technologies', points: 45, maximum: 45 },
      { name: 'experience', points: 25, maximum: 25 },
      { name: 'role', points: 15, maximum: 15 },
      { name: 'desirable', points: 10, maximum: 10 },
      { name: 'conditions', points: 5, maximum: 5 },
    ]);
  });

  it.each<[RequirementStatus[], number]>([
    [['met'], 45],
    [['partial'], 22.5],
    [['missing'], 0],
    [['met', 'missing'], 22.5],
    [['met', 'met', 'partial', 'missing'], 28.125],
  ])('averages the required technologies: %j gives %d', (statuses, points) => {
    const requirements = statuses.map((status) => requirement({ status }));
    expect(groupOf('technologies', { requirements })?.points).toBe(points);
  });

  it.each(['technology', 'education', 'language', 'other'] as const)(
    'counts a desirable %s only as desirable',
    (kind) => {
      const requirements = [
        requirement({ kind, importance: 'desirable', status: 'partial' }),
      ];
      expect(groupPoints(reading({ requirements }), YEARS)).toEqual([
        { name: 'role', points: 15, maximum: 15 },
        { name: 'desirable', points: 5, maximum: 10 },
      ]);
    },
  );

  it.each(['education', 'language', 'other'] as const)(
    'counts a required %s only as a condition',
    (kind) => {
      const requirements = [requirement({ kind, status: 'partial' })];
      expect(groupPoints(reading({ requirements }), YEARS)).toEqual([
        { name: 'role', points: 15, maximum: 15 },
        { name: 'conditions', points: 2.5, maximum: 5 },
      ]);
    },
  );

  it.each<[JobRole, number]>([
    ['backend', 15],
    ['fullstack', 15],
    ['frontend', 7.5],
    ['mobile', 0],
    ['devops', 0],
    ['data', 0],
    ['qa', 0],
    ['other', 0],
  ])('gives the role %s %d points', (role, points) => {
    expect(groupOf('role', { role })?.points).toBe(points);
  });

  it.each([
    { has: 3, asks: 0, points: 25 },
    { has: 0, asks: 0, points: 25 },
    { has: 3, asks: 2, points: 25 },
    { has: 3, asks: 3, points: 25 },
    { has: 3, asks: 4, points: 18.75 },
    { has: 3, asks: 5, points: 15 },
    { has: 0, asks: 2, points: 0 },
  ])('gives $points when he has $has years of $asks', (row) => {
    const group = groupOf('experience', { yearsRequired: row.asks }, row.has);
    expect(group?.points).toBe(row.points);
  });

  it.each<[JobLevel, number]>([
    ['intern', 25],
    ['junior', 25],
    ['semi-senior', 25],
    ['senior', 15],
    ['lead', 15],
  ])('uses the level %s without years: %d points', (level, points) => {
    expect(groupOf('experience', { level })?.points).toBe(points);
  });

  it('prefers the years to the level', () => {
    const job = { level: 'senior', yearsRequired: 3 } as const;
    expect(groupOf('experience', job)?.points).toBe(25);
  });

  it('leaves out the groups that the job does not mention', () => {
    expect(groupPoints(reading(), YEARS)).toEqual([
      { name: 'role', points: 15, maximum: 15 },
    ]);
  });
});

describe('scoreOf', () => {
  const group = (points: number, maximum: number): ScoreGroup => ({
    name: 'role',
    points,
    maximum,
  });

  it.each<[string, ScoreGroup[], number]>([
    ['adds the groups', [group(45, 45), group(15, 25), group(10, 30)], 70],
    ['scales the groups that are there to 100', [group(30, 40)], 75],
    ['rounds down', [group(74.4, 100)], 74],
    ['rounds a half up', [group(74.5, 100)], 75],
    [
      'rounds up a half that decimals leave just under, 22.499999999999996',
      [group((1 / 12) * 25, 25), group(7.5, 15), group((1 / 6) * 10, 10)],
      23,
    ],
    ['gives 0 without points', [group(0, 15)], 0],
  ])('%s', (_, groups, score) => {
    expect(scoreOf(groups)).toBe(score);
  });
});
