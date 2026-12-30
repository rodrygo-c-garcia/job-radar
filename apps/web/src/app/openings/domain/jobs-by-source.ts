import { hasClosed } from './dates';
import { sortJobs } from './groups';
import { idsOf } from './join-jobs';
import type { Job, ListedOpening } from './opening';

/** What the sites publish now that matters to the user. */
export interface PublishedJobs {
  /** Every open posting of software in his places, also the repeated ones. */
  openings: ListedOpening[];
  /** The jobs that fit him. One in two sites is here once. */
  fitting: Job[];
}

/** What a site has now for the user. */
export interface SourceJobs {
  /** The open ones of software in his places. */
  software: number;
  /** The ones of those that fit him, best score first. */
  fitting: Job[];
}

/**
 * The jobs of each site that has any. One in two sites is in both, each with its
 * own posting, because both publish it.
 */
export function jobsBySource(
  { openings, fitting }: PublishedJobs,
  now: Date,
): Map<string, SourceJobs> {
  const jobOf = new Map(
    fitting
      .filter(({ mark }) => mark.status !== 'discarded')
      .flatMap((job) => idsOf(job).map((id) => [id, job])),
  );
  // Two pages can repeat one, when something changes while they are read.
  const unique = new Map(openings.map((opening) => [opening.id, opening]));
  const postings = new Map<string, ListedOpening[]>();
  for (const opening of unique.values()) {
    // The API closes one only when it visits its site again.
    if (hasClosed(opening, now)) continue;
    const { sourceId } = opening;
    postings.set(sourceId, [...(postings.get(sourceId) ?? []), opening]);
  }
  return new Map(
    [...postings].map(([sourceId, open]) => {
      const fits = open.flatMap((opening) => {
        const job = jobOf.get(opening.id);
        return job ? { ...job, opening } : [];
      });
      return [
        sourceId,
        { software: open.length, fitting: sortJobs(fits, now) },
      ];
    }),
  );
}

/** The jobs of several sites that fit him. One in two of them counts once. */
export function countFitting(sites: readonly SourceJobs[]): number {
  const known = new Set<number>();
  let count = 0;
  for (const job of sites.flatMap(({ fitting }) => fitting)) {
    // Each site has it with its own posting, but it has the ids of all.
    const ids = idsOf(job);
    if (!ids.some((id) => known.has(id))) count++;
    for (const id of ids) known.add(id);
  }
  return count;
}
