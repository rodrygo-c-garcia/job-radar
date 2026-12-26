import type { CandidateProfile } from './candidate-profile.js';
import type { JobReading } from './job-reading.js';
import { groupPoints, scoreOf, type ScoreGroup } from './score-groups.js';
import { SCORE_RULES } from './score-rules.js';

/**
 * `apply` is "Aplicá ya" and `try` is "Podés intentar". `low` is stored without
 * an alert.
 */
export const MATCH_LEVELS = ['apply', 'try', 'low'] as const;

/** The lowest score that is not `low`, so the lowest one that is alerted. */
export const MINIMUM_ALERT_SCORE = SCORE_RULES.minimums.try;

export type MatchLevel = (typeof MATCH_LEVELS)[number];

export type BrakeName = keyof typeof SCORE_RULES.brakes;

export interface Brake {
  name: BrakeName;
  /** The highest score that it allows. */
  limit: number;
}

/** The score of one job and all that is needed to explain it. */
export interface MatchScore {
  /** From 0 to 100. */
  score: number;
  /** What the groups give, from 0 to 100, without the limit of the brakes. */
  scoreBeforeBrakes: number;
  level: MatchLevel;
  groups: ScoreGroup[];
  /** The ones that alone would lower the score, the lowest limit first. */
  brakes: Brake[];
  rulesVersion: number;
}

export function scoreJob(
  reading: JobReading,
  { yearsOfExperience }: Pick<CandidateProfile, 'yearsOfExperience'>,
): MatchScore {
  const groups = groupPoints(reading, yearsOfExperience);
  const scoreBeforeBrakes = scoreOf(groups);
  const brakes = findBrakes(reading, yearsOfExperience)
    .map((name) => ({ name, limit: SCORE_RULES.brakes[name] }))
    .filter(({ limit }) => limit < scoreBeforeBrakes)
    .toSorted((one, other) => one.limit - other.limit);
  const score = brakes[0]?.limit ?? scoreBeforeBrakes;

  return {
    score,
    scoreBeforeBrakes,
    level: levelOf(score),
    groups,
    brakes,
    rulesVersion: SCORE_RULES.version,
  };
}

export function levelOf(score: number): MatchLevel {
  if (score >= SCORE_RULES.minimums.apply) return 'apply';
  if (score >= SCORE_RULES.minimums.try) return 'try';
  return 'low';
}

/** Every brake of the job, even if its score is already lower. */
function findBrakes(
  reading: JobReading,
  yearsOfExperience: number,
): BrakeName[] {
  const { requirements, level, isPaid } = reading;
  const technologies = requirements.filter(({ kind }) => kind === 'technology');
  const brakes: BrakeName[] = [];

  if (technologies.some(({ isMain, status }) => isMain && status === 'missing'))
    brakes.push('main-technology-missing');
  if (level === 'intern' && isPaid === false) brakes.push('unpaid-internship');
  if (level === 'intern' && isPaid === null)
    brakes.push('internship-pay-unknown');
  if (isAboveExperience(reading, yearsOfExperience))
    brakes.push('above-his-experience');
  if (technologies.length === 0) brakes.push('no-technologies');
  return brakes;
}

/** As in the groups, the level counts only when the job does not say years. */
function isAboveExperience(
  { yearsRequired, level }: JobReading,
  yearsOfExperience: number,
): boolean {
  if (yearsRequired === null) return level === 'senior' || level === 'lead';
  return yearsRequired - yearsOfExperience >= SCORE_RULES.yearsShort;
}
