import { SCORE_RULES } from '../../shared/domain/score-rules';
import { brakeText } from './brakes';
import { hasClosed } from './dates';
import type { Job, MatchLevel } from './opening';

export const LEVEL_NAMES: Record<MatchLevel, string> = {
  apply: 'Aplicá ya',
  try: 'Podés intentar',
  low: 'Sin aviso',
};

const { apply: APPLY, try: TRY } = SCORE_RULES.minimums;

/** In the order of the page. */
const GROUPS = [
  { name: 'apply', title: LEVEL_NAMES.apply, note: `${APPLY} puntos o más` },
  {
    name: 'try',
    title: LEVEL_NAMES.try,
    note: `De ${TRY} a ${APPLY - 1} puntos`,
  },
  {
    name: 'pending',
    title: 'Sin analizar',
    note: 'La IA las lee en unos minutos',
  },
  {
    name: 'low',
    title: 'Guardadas sin avisarte',
    note: `Menos de ${TRY} puntos`,
  },
] as const;

export interface JobGroup {
  name: (typeof GROUPS)[number]['name'];
  title: string;
  note: string;
  jobs: Job[];
}

/** The title of the part of the list that has the jobs of a level. */
export function listTitle(level: MatchLevel): string {
  return GROUPS.find(({ name }) => name === level)?.title ?? '';
}

/** The groups with something, each one already in order. */
export function groupJobs(jobs: readonly Job[], now: Date): JobGroup[] {
  const sorted = sortJobs(jobs, now);
  return GROUPS.map((group) => ({
    ...group,
    jobs: sorted.filter(
      ({ match }) => (match?.level ?? 'pending') === group.name,
    ),
  })).filter((group) => group.jobs.length > 0);
}

/**
 * The highest score, then the highest one without the brakes, then what closes
 * first, then the newest.
 */
export function sortJobs(jobs: readonly Job[], now: Date): Job[] {
  return jobs.toSorted(
    (one, other) =>
      scoreOf(other) - scoreOf(one) ||
      (other.match?.scoreBeforeBrakes ?? 0) -
        (one.match?.scoreBeforeBrakes ?? 0) ||
      compare(closingTime(one, now), closingTime(other, now)) ||
      postedTime(other) - postedTime(one),
  );
}

/**
 * What sets the highest score of a job, in words, the lowest one first. Without
 * the ones that the panel does not know yet.
 */
export function limitsOf({ opening, match }: Job): string[] {
  if (!match) return [];
  const job = {
    location: opening.location,
    workplace: match.workplace,
    acceptsBolivia: opening.acceptsBolivia,
  };
  return match.brakes.flatMap(({ name }) => brakeText(name, job) ?? []);
}

/**
 * Why a job has no alert or no score. Empty for one that fits, and for one with
 * a limit, which already says why.
 */
export function noteOf(job: Job, now: Date): string {
  const { opening, match } = job;
  if (!match) {
    return hasClosed(opening, now)
      ? 'Cerró antes de que la IA la leyera'
      : 'La IA la lee en unos minutos';
  }
  const isExplained = match.level !== 'low' || limitsOf(job).length > 0;
  return isExplained ? '' : 'Pocas coincidencias con tu perfil';
}

function scoreOf({ match }: Job): number {
  return match?.score ?? -1;
}

/** Without a publication date, the day it was found. */
function postedTime({ opening }: Job): number {
  return Date.parse(opening.postedAt ?? opening.firstSeenAt);
}

/** Without a closing ahead it goes last. */
function closingTime({ opening }: Job, now: Date): number {
  return opening.closesAt === null || hasClosed(opening, now)
    ? Infinity
    : Date.parse(opening.closesAt);
}

/** A subtraction of two infinites is not a number. */
function compare(one: number, other: number): number {
  return one === other ? 0 : one - other;
}
