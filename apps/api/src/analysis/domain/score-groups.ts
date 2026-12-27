import type { JobReading, JobRequirement } from './job-reading.js';
import { SCORE_RULES } from './score-rules.js';

export type ScoreGroupName = keyof typeof SCORE_RULES.weights;

export interface ScoreGroup {
  name: ScoreGroupName;
  /** Not rounded. */
  points: number;
  maximum: number;
}

/** The points of each group. One that the job does not mention is not there. */
export function groupPoints(
  reading: JobReading,
  yearsOfExperience: number,
): ScoreGroup[] {
  const { requirements, role } = reading;
  const required = requirements.filter(
    ({ importance }) => importance === 'required',
  );

  // Each value goes from 0 to 1, or is null when the group is absent.
  const values: Record<ScoreGroupName, number | null> = {
    technologies: averageStatus(
      required.filter(({ kind }) => kind === 'technology'),
    ),
    experience: experienceValue(reading, yearsOfExperience),
    role: SCORE_RULES.roles[role],
    desirable: averageStatus(
      requirements.filter(({ importance }) => importance === 'desirable'),
    ),
    conditions: averageStatus(
      required.filter(({ kind }) => kind !== 'technology'),
    ),
  };

  const groups: ScoreGroup[] = [];
  for (const name of Object.keys(values) as ScoreGroupName[]) {
    const value = values[name];
    const maximum = SCORE_RULES.weights[name];
    if (value !== null) groups.push({ name, points: value * maximum, maximum });
  }
  return groups;
}

/** From 0 to 100, as if the groups that are there were the whole job. */
export function scoreOf(groups: readonly ScoreGroup[]): number {
  const points = sum(groups.map((group) => group.points));
  const maximum = sum(groups.map((group) => group.maximum));
  const exact = (points * 100) / maximum;
  // A half can arrive as 22.499999999999996, and it must still round up.
  return Math.round(Number(exact.toFixed(6)));
}

function averageStatus(requirements: readonly JobRequirement[]): number | null {
  if (requirements.length === 0) return null;
  const values = requirements.map(({ status }) => SCORE_RULES.statuses[status]);
  return sum(values) / values.length;
}

/** The years decide. The level counts only when the job does not say them. */
function experienceValue(
  { yearsRequired, level }: JobReading,
  yearsOfExperience: number,
): number | null {
  if (yearsRequired === null) return SCORE_RULES.levels[level];
  if (yearsOfExperience >= yearsRequired) return 1;
  return yearsOfExperience / yearsRequired;
}

function sum(numbers: readonly number[]): number {
  return numbers.reduce((total, number) => total + number, 0);
}
