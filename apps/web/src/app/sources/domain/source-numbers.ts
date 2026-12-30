import { HOME } from '../../shared/domain/countries';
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

/** `counts` is null when they are not known. */
export function numbersOf(
  { country, lastRun }: Source,
  counts: JobCounts | null,
): SourceNumbers {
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
  // And nothing stored of such a site does not mean that it has nothing.
  if (!counts || (published.length === 0 && counts.software === 0)) {
    return { headline: null, steps: published };
  }
  const { fits } = counts;
  const label = fits === 1 ? 'encaja con tu CV' : 'encajan con tu CV';
  return {
    headline: fits === 0 ? 'Ninguna para vos por ahora' : `${fits} ${label}`,
    steps: [
      ...published,
      {
        count: counts.software,
        label:
          country === HOME
            ? 'de software en tus lugares'
            : 'de software, en español y remotas',
      },
    ],
  };
}
