import { SCORE_RULES } from '../../shared/domain/score-rules';
import { closingOf, daysToClose } from './dates';
import { sortJobs } from './groups';
import { isToDecide } from './mark';
import type { Job, MatchLevel } from './opening';

const SOON_DAYS = 14;
const SOON_JOBS = 4;

/**
 * The job to look at first: one that closes in 3 days or less, or else the one
 * with the best score. Null when none of the ones to decide fits.
 */
export function pickFeatured(jobs: readonly Job[], now: Date): Job | null {
  const fitting = pickFitting(jobs, now);
  return (
    fitting.find(({ opening }) => closingOf(opening, now).isUrgent) ??
    fitting[0] ??
    null
  );
}

/** The ones to decide that fit him and close first, the best first in a day. */
export function pickClosingSoon(
  jobs: readonly Job[],
  featured: Job | null,
  now: Date,
): Job[] {
  return pickFitting(jobs, now)
    .filter((job) => job !== featured)
    .map((job) => ({ job, days: daysToClose(job.opening, now) ?? Infinity }))
    .filter(({ days }) => days <= SOON_DAYS)
    .toSorted((one, other) => one.days - other.days)
    .slice(0, SOON_JOBS)
    .map(({ job }) => job);
}

export interface Greeting {
  title: string;
  /** What that number means. */
  note: string;
  /** To the group that has them. Null without any. */
  link: { group: MatchLevel; text: string } | null;
}

/** What there is to do today, with the words of the groups of the list. */
export function greetingOf(jobs: readonly Job[], now: Date): Greeting {
  const { apply, try: lowest } = SCORE_RULES.minimums;
  const best = toDecide(jobs, 'apply', now).length;
  if (best > 0) {
    return {
      title: `Tenés ${best} ${best === 1 ? 'vacante' : 'vacantes'} para aplicar ya`,
      note:
        best === 1
          ? `Suma ${apply} puntos o más. Es la que mejor encaja con tu perfil.`
          : `Suman ${apply} puntos o más. Son las que mejor encajan con tu perfil.`,
      link: { group: 'apply', text: whichText(best) },
    };
  }
  const possible = toDecide(jobs, 'try', now).length;
  if (possible > 0) {
    const verb = possible === 1 ? 'Suma' : 'Suman';
    return {
      title: `Tenés ${possible} para intentar`,
      note: `${verb} de ${lowest} a ${apply - 1} puntos. Mirá qué te falta antes de postular.`,
      link: { group: 'try', text: whichText(possible) },
    };
  }
  return {
    title: 'Hoy no hay nada nuevo para aplicar',
    note: nothingText(jobs.filter((job) => isToDecide(job, now))),
    link: null,
  };
}

function whichText(count: number): string {
  return count === 1 ? 'Ver cuál es' : 'Ver cuáles son';
}

/** Why none of the ones to decide is worth applying to. */
function nothingText(left: readonly Job[]): string {
  if (left.length === 0) return 'No te queda ninguna por decidir.';
  if (left.some(({ match }) => match === null)) {
    return 'La IA todavía está leyendo algunas vacantes.';
  }
  return `Las que te quedan por decidir suman menos de ${SCORE_RULES.minimums.try} puntos.`;
}

/** The words of the link to all of them. */
export function seeAllText(jobs: readonly Job[], now: Date): string {
  const best = toDecide(jobs, 'apply', now).length;
  if (best === 0) return 'Ver tus vacantes';
  return best === 1
    ? 'Ver la vacante para aplicar ya'
    : `Ver las ${best} para aplicar ya`;
}

/** The ones to decide that close today, the best first. */
export function pickClosingToday(jobs: readonly Job[], now: Date): Job[] {
  return sortJobs(jobs, now).filter(
    (job) => isToDecide(job, now) && daysToClose(job.opening, now) === 0,
  );
}

/** The ones to decide with points enough to apply or to try, the best first. */
function pickFitting(jobs: readonly Job[], now: Date): Job[] {
  return sortJobs(
    [...toDecide(jobs, 'apply', now), ...toDecide(jobs, 'try', now)],
    now,
  );
}

function toDecide(jobs: readonly Job[], level: MatchLevel, now: Date): Job[] {
  return jobs.filter(
    (job) => job.match?.level === level && isToDecide(job, now),
  );
}
