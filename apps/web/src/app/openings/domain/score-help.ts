import { type GroupName, SCORE_RULES } from '../../shared/domain/score-rules';
import type { MatchLevel } from './opening';
import { GROUP_NAMES } from './score-groups';

const { brakes, minimums, partial, weights } = SCORE_RULES;

export interface Zone {
  level: MatchLevel;
  /** Both included. */
  from: number;
  to: number;
}

/** The scale from its start to its end. */
export function zones(): Zone[] {
  return [
    { level: 'low', from: 0, to: minimums.try - 1 },
    { level: 'try', from: minimums.try, to: minimums.apply - 1 },
    { level: 'apply', from: minimums.apply, to: 100 },
  ];
}

export interface MarkedScore {
  score: number;
  level: MatchLevel;
}

/** Where the score of a job is in the scale. Null when there is no job. */
export function markedScore(score: number | null): MarkedScore | null {
  if (score === null) return null;
  const zone = zones().find(({ to }) => score <= to);
  return { score, level: zone?.level ?? 'apply' };
}

export interface ExamplePart {
  name: GroupName;
  points: number;
  maximum: number;
}

export interface Example {
  parts: ExamplePart[];
  sum: number;
  limit: number;
}

/** What he has of each group: he is short of years, and of one desirable. */
const EXAMPLE_SHARES: Record<GroupName, number> = {
  technologies: 1,
  experience: 3 / 5,
  role: 1,
  desirable: partial,
  conditions: 1,
};

/**
 * A job that asks for 5 years to someone with 3. The README of the API explains
 * the score with the same one.
 */
export function exampleOf(): Example {
  const parts = GROUP_NAMES.map((name) => ({
    name,
    points: Math.round(weights[name] * EXAMPLE_SHARES[name]),
    maximum: weights[name],
  }));
  return {
    parts,
    sum: parts.reduce((sum, { points }) => sum + points, 0),
    limit: brakes['above-his-experience'],
  };
}
