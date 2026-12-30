import { MINIMUM_SHOWN, type BrakeName } from '../../shared/domain/score-rules';
import { hasClosed } from './dates';
import type { Job } from './opening';

const NOT_FROM_HERE: BrakeName = 'not-from-here';

export interface ShownJobs {
  shown: Job[];
  /** How many open ones are left out. */
  hidden: number;
}

/** Without the jobs that are of no use to him. The API still has them. */
export function splitShown(jobs: readonly Job[], now: Date): ShownJobs {
  return {
    shown: jobs.filter(isShown),
    hidden: jobs.filter((job) => !isShown(job) && !hasClosed(job.opening, now))
      .length,
  };
}

/** Why the list has fewer jobs than the radar. Empty when it has them all. */
export function hiddenText(count: number): string {
  if (count === 0) return '';
  return count === 1
    ? `No te mostramos 1 vacante: tiene menos de ${MINIMUM_SHOWN} puntos o no la podés hacer desde Bolivia.`
    : `No te mostramos ${count} vacantes: tienen menos de ${MINIMUM_SHOWN} puntos o no las podés hacer desde Bolivia.`;
}

/** What he decided on stays, and so does what has no score yet. */
function isShown({ match, mark }: Job): boolean {
  const isDecided = mark.status !== 'new' && mark.status !== 'seen';
  if (isDecided || !match) return true;
  return (
    match.score >= MINIMUM_SHOWN &&
    !match.brakes.some(({ name }) => name === NOT_FROM_HERE)
  );
}
