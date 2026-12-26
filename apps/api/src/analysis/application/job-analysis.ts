import type { CurrentAnalysis } from './ports/analysis-repository.port.js';

/**
 * The analysis that speaks for a job: the first one that can be read, in the
 * order of the openings. Without any, the first damaged one, or undefined.
 */
export function chooseAnalysis(
  openingIds: readonly number[],
  stored: ReadonlyMap<number, CurrentAnalysis>,
): CurrentAnalysis | undefined {
  const found = openingIds.flatMap((id) => stored.get(id) ?? []);
  return found.find(({ analysis }) => analysis !== null) ?? found[0];
}
