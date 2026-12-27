import {
  dateText,
  dayAndHourText,
  daysBetween,
} from '../../shared/domain/la-paz-time';
import type { Source } from './source';

/** When a site was last read, or null when none could be. */
export function lastReadText(
  sources: readonly Source[],
  now: Date,
): string | null {
  const times = sources.flatMap(({ lastRun }) =>
    lastRun && lastRun.status !== 'failed'
      ? Date.parse(lastRun.finishedAt)
      : [],
  );
  if (times.length === 0) return null;
  const last = new Date(Math.max(...times));
  // The hour of an old one says nothing.
  const when =
    daysBetween(last, now) > 1
      ? dateText(last, now)
      : dayAndHourText(last, now);
  return `Última búsqueda: ${when}`;
}

export interface NextRead {
  when: string;
  /** How long until then. Null when it is about to start. */
  left: string | null;
}

/** When a site will be read, or null when all are off. */
export function findNextRead(
  sources: readonly Source[],
  now: Date,
): NextRead | null {
  const times = sources.flatMap(({ enabled, nextRunAt }) =>
    enabled && nextRunAt !== null ? Date.parse(nextRunAt) : [],
  );
  if (times.length === 0) return null;
  const next = new Date(Math.min(...times));
  if (next <= now) return { when: 'en unos minutos', left: null };
  return { when: dayAndHourText(next, now), left: timeLeftText(next, now) };
}

/** The one of a site, only when it is not the next one of all of them. */
export function ownNextReadText(
  source: Source,
  sources: readonly Source[],
  now: Date,
): string | null {
  const own = findNextRead([source], now);
  if (!own || own.when === findNextRead(sources, now)?.when) return null;
  return searchText(own);
}

/** The same, as a sentence. */
export function nextReadText(
  sources: readonly Source[],
  now: Date,
): string | null {
  const next = findNextRead(sources, now);
  return next && `${searchText(next)}.`;
}

/** It is understood alone, without a title next to it. */
function searchText({ when }: NextRead): string {
  return `El radar vuelve a buscar ${when}`;
}

function timeLeftText(next: Date, now: Date): string {
  const minutes = Math.ceil((next.getTime() - now.getTime()) / 60_000);
  const hours = Math.floor(minutes / 60);
  const parts = [
    hours > 0 && `${hours} h`,
    minutes % 60 > 0 && `${minutes % 60} min`,
  ];
  return `en ${parts.filter(Boolean).join(' ')}`;
}
