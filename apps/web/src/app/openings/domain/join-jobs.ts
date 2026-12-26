import type { Job } from './opening';

/**
 * The analyzed jobs and then the ones that wait. The API gives an analyzed job
 * once, but every posting of the others, so here each job is one too. When its
 * data changes while its pages are read, it can also repeat one.
 */
export function joinJobs(
  analyzed: readonly Job[],
  waiting: readonly Job[],
): Job[] {
  const known = new Set<number>();
  return [...analyzed, ...waiting].filter((job) => {
    const ids = idsOf(job);
    const isKnown = ids.some((id) => known.has(id));
    for (const id of ids) known.add(id);
    return !isKnown;
  });
}

/** The ones of all its postings. */
export function idsOf({
  opening,
  sameJob,
}: Pick<Job, 'opening' | 'sameJob'>): number[] {
  return [opening.id, ...sameJob.map(({ openingId }) => openingId)];
}
