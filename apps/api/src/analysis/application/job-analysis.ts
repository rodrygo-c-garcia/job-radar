import type { Analysis } from '../domain/analysis.js';
import type { OpeningContent } from '../domain/opening-content.js';
import { contentVersionOf } from './content-version.js';
import type { CurrentAnalysis } from './ports/analysis-repository.port.js';

/**
 * The analysis that speaks for a job: the first one, in the order of the
 * openings, that was made for what its opening says now. Without any, the latest
 * one. Without one that can be read, the first damaged one, or undefined.
 */
export function chooseAnalysis(
  openingIds: readonly number[],
  stored: ReadonlyMap<number, CurrentAnalysis>,
  openings: ReadonlyMap<number, OpeningContent>,
): CurrentAnalysis | undefined {
  const found = openingIds.flatMap((id) => stored.get(id) ?? []);
  const readable = found.filter(isReadable);
  const isOfNow = ({ openingId, analysis }: ReadableAnalysis) => {
    const opening = openings.get(openingId);
    return opening && contentVersionOf(opening) === analysis.contentVersion;
  };
  return readable.find(isOfNow) ?? readable.toSorted(byLatest)[0] ?? found[0];
}

type ReadableAnalysis = CurrentAnalysis & { analysis: Analysis };

function isReadable(one: CurrentAnalysis): one is ReadableAnalysis {
  return one.analysis !== null;
}

function byLatest(one: ReadableAnalysis, other: ReadableAnalysis): number {
  return (
    other.analysis.analyzedAt.getTime() - one.analysis.analyzedAt.getTime()
  );
}
