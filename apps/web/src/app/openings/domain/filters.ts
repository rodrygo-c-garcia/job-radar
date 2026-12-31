import { isInView, type View, VIEWS } from './mark';
import type { Job } from './opening';
import { finderOf } from '../../shared/domain/plain-text';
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
  /** Null while the jobs are not known. */
  count: number | null;
}

export function filterJobs(
  jobs: readonly Job[],
  { text, where }: Pick<Filters, 'text' | 'where'>,
): Job[] {
  const isFound = finderOf(text);
  return jobs.filter(
    ({ opening, match }) =>
      isInWhere(opening, where, match?.workplace) &&
      isFound(`${opening.title} ${opening.company}`),
  );
}

/** `jobs` is null while they are not known. */
export function countViews(
  jobs: readonly Job[] | null,
  now: Date,
): CountedView[] {
  return VIEWS.map((view) => ({
    ...view,
    count: jobs && jobs.filter((job) => isInView(job, view, now)).length,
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
