import { isInView, type View, VIEWS } from './mark';
import type { Job } from './opening';
import { toPlain } from '../../shared/domain/plain-text';
import { isInWhere, type Where } from './where';

export interface Filters {
  /** Words of the title or the company. */
  text: string;
  where: Where;
  view: View;
}

/** The names of the filters in the URL. An empty one is not there. */
export type FilterChange = Partial<
  Record<'q' | 'pais' | 'lugar' | 'ver', string>
>;

export interface CountedView extends View {
  count: number;
}

export function filterJobs(
  jobs: readonly Job[],
  { text, where }: Pick<Filters, 'text' | 'where'>,
): Job[] {
  const words = toPlain(text).split(' ').filter(Boolean);
  return jobs.filter(({ opening }) => {
    const written = toPlain(`${opening.title} ${opening.company}`);
    return (
      isInWhere(opening, where) && words.every((word) => written.includes(word))
    );
  });
}

export function countViews(jobs: readonly Job[], now: Date): CountedView[] {
  return VIEWS.map((view) => ({
    ...view,
    count: jobs.filter((job) => isInView(job, view, now)).length,
  }));
}

/** The filters as the URL has them, without the usual ones. */
export function addressOf({
  text,
  where,
  view,
}: Filters): Required<FilterChange> {
  return { q: text, ...whereAddress(where), ver: viewAddress(view) };
}

export function whereAddress({ country, place }: Where) {
  return { pais: country ?? '', lugar: place ?? '' };
}

export function viewAddress({ value }: View): string {
  return value === VIEWS[0]?.value ? '' : value;
}
