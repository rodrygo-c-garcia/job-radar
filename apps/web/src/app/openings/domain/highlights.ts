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
  const fitting = sortJobs(
    [...toDecide(jobs, 'apply', now), ...toDecide(jobs, 'try', now)],
    now,
  );
  return (
    fitting.find(({ opening }) => closingOf(opening, now).isUrgent) ??
    fitting[0] ??
    null
  );
}

/** The ones to decide that close first, whatever their score. */
export function pickClosingSoon(
  jobs: readonly Job[],
  featured: Job | null,
  now: Date,
): Job[] {
  return sortJobs(jobs, now)
    .filter((job) => job !== featured && isToDecide(job, now))
    .map((job) => ({ job, days: daysToClose(job.opening, now) ?? Infinity }))
    .filter(({ days }) => days <= SOON_DAYS)
    .toSorted((one, other) => one.days - other.days)
    .slice(0, SOON_JOBS)
    .map(({ job }) => job);
}

/** How many of the ones to decide fit. */
export function fitText(jobs: readonly Job[], now: Date): string {
  const best = toDecide(jobs, 'apply', now).length;
  if (best > 0) return best === 1 ? 'Una va con vos' : `${best} van con vos`;
  const possible = toDecide(jobs, 'try', now).length;
  if (possible === 0) return 'Estás al día';
  return possible === 1 ? 'Una para intentar' : `${possible} para intentar`;
}

/** The words of the link to all of them. */
export function seeAllText(jobs: readonly Job[], now: Date): string {
  const best = toDecide(jobs, 'apply', now).length;
  if (best === 0) return 'Ver tus vacantes';
  return best === 1
    ? 'Ver la que va con vos'
    : `Ver las ${best} que van con vos`;
}

/** The ones to decide that close today, the best first. */
export function pickClosingToday(jobs: readonly Job[], now: Date): Job[] {
  return sortJobs(jobs, now).filter(
    (job) => isToDecide(job, now) && daysToClose(job.opening, now) === 0,
  );
}

function toDecide(jobs: readonly Job[], level: MatchLevel, now: Date): Job[] {
  return jobs.filter(
    (job) => job.match?.level === level && isToDecide(job, now),
  );
}
