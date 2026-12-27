import type { Source } from './source';

/**
 * First what the user should know: the sites with problems, then the ones with
 * jobs that fit him, the most first. Then the rest, and last the ones that are
 * off. In each group they stay as the API has them.
 */
export function orderSources(
  sources: readonly Source[],
  fitsOf: (id: string) => number,
): Source[] {
  return sources
    .map((source) => ({ source, ...placeOf(source, fitsOf(source.id)) }))
    .toSorted((one, other) => one.group - other.group || other.fits - one.fits)
    .map(({ source }) => source);
}

/** `fits` only counts among the ones that go first because of it. */
function placeOf(
  { enabled, failingSince }: Source,
  fits: number,
): { group: number; fits: number } {
  if (!enabled) return { group: 3, fits: 0 };
  if (failingSince !== null) return { group: 0, fits: 0 };
  return fits > 0 ? { group: 1, fits } : { group: 2, fits: 0 };
}
