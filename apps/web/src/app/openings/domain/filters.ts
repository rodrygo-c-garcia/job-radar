import { isInView, type View, VIEWS } from './mark';
import type { Job } from './opening';
import { isInPlace, type Place } from './place';
import { toPlain } from '../../shared/domain/plain-text';

export interface Filters {
  /** Words of the title or the company. */
  text: string;
  /** Null is every place. */
  place: Place | null;
}

export interface CountedView extends View {
  count: number;
}

export function filterJobs(
  jobs: readonly Job[],
  { text, place }: Filters,
): Job[] {
  const words = toPlain(text).split(' ').filter(Boolean);
  return jobs.filter(({ opening }) => {
    const written = toPlain(`${opening.title} ${opening.company}`);
    return (
      isInPlace(opening, place) && words.every((word) => written.includes(word))
    );
  });
}

export function countViews(jobs: readonly Job[], now: Date): CountedView[] {
  return VIEWS.map((view) => ({
    ...view,
    count: jobs.filter((job) => isInView(job, view, now)).length,
  }));
}
