import { filterJobs, type Filters } from './filters';
import { isInView, readView, type View } from './mark';
import type { Job } from './opening';
import { ANYWHERE, whereKey, whereWords } from './where';

/** Filters that do have jobs, or none at all. */
export interface WayOut {
  text: string;
  filters: Filters;
}

export interface EmptyList {
  title: string;
  why: string;
  /** The nearest one first. */
  ways: WayOut[];
}

const TO_DECIDE = readView('');
const ALL = readView('todas');
const MOST_WAYS = 2;

/** Why the filters show nothing, when there are jobs, and how to see some. */
export function emptyList(
  jobs: readonly Job[],
  filters: Filters,
  now: Date,
): EmptyList {
  const counted = nearFilters(filters)
    .map((near) => ({ near, count: countJobs(jobs, near, now) }))
    .filter(({ count }) => count > 0);
  // One that shows the same with another mark says nothing new.
  const ways = counted
    .filter(
      (one, index) =>
        counted.findIndex(
          (other) =>
            other.count === one.count &&
            other.near.text === one.near.text &&
            whereKey(other.near.where) === whereKey(one.near.where),
        ) === index,
    )
    .slice(0, MOST_WAYS);
  return {
    ...reasonOf(
      filters,
      ways.map(({ near }) => near),
    ),
    ways:
      ways.length > 0
        ? ways.map(({ near, count }) => ({
            text: seeText(count, near),
            filters: near,
          }))
        : [
            {
              text: 'Sacar los filtros',
              filters: { text: '', where: ANYWHERE, view: TO_DECIDE },
            },
          ],
  };
}

function reasonOf(
  filters: Filters,
  [nearest, ...others]: Filters[],
): Pick<EmptyList, 'title' | 'why'> {
  const { text, where, view } = filters;
  if (!text.trim() && whereKey(where) === whereKey(ANYWHERE)) {
    return view === TO_DECIDE
      ? { title: 'Estás al día', why: 'No te queda ninguna por decidir.' }
      : {
          title: 'Todavía no hay ninguna',
          why: 'Cuando marques una vacante así, la vas a encontrar acá.',
        };
  }
  const title = `No hay vacantes ${inWords(filters)}`;
  if (!nearest) {
    return { title, why: 'Con todo eso a la vez no aparece ninguna.' };
  }
  if (nearest.text !== text) {
    const isElsewhere = others.some((other) => other.text === text);
    return {
      title,
      why: isElsewhere
        ? 'Esas palabras están en otros lugares.'
        : 'Ningún puesto ni empresa tiene esas palabras.',
    };
  }
  if (whereKey(nearest.where) !== whereKey(where)) {
    return { title, why: 'Hay en otros lugares.' };
  }
  return {
    title,
    why:
      view === TO_DECIDE
        ? 'Las que hay ya las marcaste o cerraron.'
        : 'Todavía no marcaste ninguna así, pero hay otras.',
  };
}

/** From the one that changes the least to the one that changes the most. */
function nearFilters(filters: Filters): Filters[] {
  const { text, where, view } = filters;
  const views = [TO_DECIDE, ALL].filter((one) => one !== view);
  const changes: Partial<Filters>[] = [
    ...views.map((one) => ({ view: one })),
    ...(text.trim() ? [{ text: '' }] : []),
    ...(where.place ? [{ where: { ...where, place: null } }] : []),
    { where: ANYWHERE },
    // The words that no other one finds are not in any job.
    ...(text.trim() ? [{ where: ANYWHERE, view: ALL }] : []),
    ...(text.trim() ? views.map((one) => ({ text: '', view: one })) : []),
  ];
  return changes.map((change) => ({ ...filters, ...change }));
}

function countJobs(jobs: readonly Job[], filters: Filters, now: Date): number {
  return filterJobs(jobs, filters).filter((job) =>
    isInView(job, filters.view, now),
  ).length;
}

function seeText(count: number, filters: Filters): string {
  const many = count === 1 ? 'la única' : `las ${count}`;
  return `Ver ${many} ${inWords(filters)}`.trim();
}

/** "con «java» de Perú en Postuladas". */
function inWords({ text, where, view }: Filters): string {
  const words = text.trim();
  return [words && `con «${words}»`, whereWords(where), viewWords(view)]
    .filter(Boolean)
    .join(' ');
}

function viewWords(view: View): string {
  if (view === ALL) return '';
  return view === TO_DECIDE ? 'por decidir' : `en ${view.name}`;
}
