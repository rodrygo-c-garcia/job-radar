import type { Source } from './source';

/** The open jobs of a site: of software in his places, and of those that fit. */
export interface JobCounts {
  software: number;
  fits: number;
}

export interface SourceNumbers {
  /** Null when it is not known how many fit him. */
  headline: string | null;
  /** The ones that it is chosen from, only with what is known. */
  steps: { count: number; label: string }[];
}

/**
 * Whether the numbers of a site can be said. Nothing stored of one whose read
 * went wrong does not mean that it has nothing.
 */
export function isCountKnown(
  { lastRun }: Source,
  { software }: Pick<JobCounts, 'software'>,
): boolean {
  return lastRun?.status === 'ok' || software > 0;
}

/** `counts` is null when they are not known. */
export function numbersOf(
  source: Source,
  counts: JobCounts | null,
): SourceNumbers {
  const { lastRun } = source;
  // A read that went wrong counts nothing, which is not the same as zero.
  const published =
    lastRun?.status === 'ok'
      ? [
          {
            count: lastRun.found,
            label: lastRun.found === 1 ? 'publicada' : 'publicadas',
          },
        ]
      : [];
  if (!counts || !isCountKnown(source, counts)) {
    return { headline: null, steps: published };
  }
  const { fits } = counts;
  const label = fits === 1 ? 'encaja con tu CV' : 'encajan con tu CV';
  return {
    headline: fits === 0 ? 'Ninguna para vos por ahora' : `${fits} ${label}`,
    steps: [
      ...published,
      { count: counts.software, label: 'de software en tus lugares' },
    ],
  };
}
