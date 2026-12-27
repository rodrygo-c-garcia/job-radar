import { brakeInWords, type MatchBrake } from './brake-words.js';
import type { MatchWorkplace } from './workplace-words.js';

/** The levels that are worth a message. `low` is only stored. */
export type AlertLevel = 'apply' | 'try';

export interface MatchedRequirement {
  /** As the job says it, so it can be long. */
  text: string;
  kind: 'technology' | 'education' | 'language' | 'other';
  importance: 'required' | 'desirable';
  /** The job is about it. */
  isMain: boolean;
  status: 'met' | 'partial' | 'missing';
}

/** How a job fits the candidate, as the analysis says it. */
export interface JobMatch {
  /** From 0 to 100. */
  score: number;
  level: AlertLevel | 'low';
  /** The ones that acted. */
  brakes: readonly MatchBrake[];
  requirements: readonly MatchedRequirement[];
  /** The one of the job. `level` is the one of the score. */
  jobLevel: string;
  /** Null when the job does not say it. */
  yearsRequired: number | null;
  yearsOfExperience: number;
  /** One or two sentences in Spanish. */
  reason: string;
  /** What to know before applying, in Spanish. */
  warnings: readonly string[];
  /** Null when the analysis does not say it. */
  workplace: MatchWorkplace | null;
}

/** What a message says about the match of a job. */
export interface AlertedMatch {
  score: number;
  level: AlertLevel;
  met: string[];
  /** Missing, or met only in part. */
  missing: { text: string; isDesirable: boolean }[];
  /** In Spanish, why the score is not higher. */
  brakes: string[];
  warnings: string[];
  reason: string;
}

/** A message is read on a phone, so it has only the most important things. */
const MAX_MET = 5;
const MAX_MISSING = 4;
const MAX_WARNINGS = 2;

export function toAlertedMatch(
  match: JobMatch & { level: AlertLevel },
  /** The place of the job, in normal case. */
  city: string,
): AlertedMatch {
  const requirements = match.requirements.filter(({ text }) => text.trim());
  const met = requirements.filter(({ status }) => status === 'met');
  const missing = requirements.filter(({ status }) => status !== 'met');
  return {
    score: match.score,
    level: match.level,
    met: withoutObvious(met)
      .toSorted(byImportance)
      .slice(0, MAX_MET)
      .map(({ text }) => text),
    missing: missing
      .toSorted(
        (one, other) =>
          byImportance(one, other) ||
          Number(one.status === 'partial') - Number(other.status === 'partial'),
      )
      .slice(0, MAX_MISSING)
      .map(({ text, importance }) => ({
        text,
        isDesirable: importance === 'desirable',
      })),
    brakes: match.brakes.map((brake) => brakeInWords(brake, match, city)),
    warnings: match.warnings
      .filter((warning) => warning.trim())
      .slice(0, MAX_WARNINGS),
    reason: match.reason,
  };
}

/** His studies and languages say little next to the technologies that he has. */
function withoutObvious(
  met: readonly MatchedRequirement[],
): readonly MatchedRequirement[] {
  if (!met.some(({ kind }) => kind === 'technology')) return met;
  return met.filter(({ kind }) => kind !== 'education' && kind !== 'language');
}

function byImportance(
  one: MatchedRequirement,
  other: MatchedRequirement,
): number {
  return rank(one) - rank(other);
}

function rank({ isMain, importance }: MatchedRequirement): number {
  if (importance === 'desirable') return 2;
  return isMain ? 0 : 1;
}
