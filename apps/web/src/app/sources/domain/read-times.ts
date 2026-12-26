import {
  dateText,
  dayAndHourText,
  daysBetween,
  hourText,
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
  const days = daysBetween(last, now);
  if (days === 0) return `Leído a las ${hourText(last)}`;
  if (days === 1) return `Leído ayer a las ${hourText(last)}`;
  return `Leído el ${dateText(last, now)}`;
}

/** When a site will be read, or null when all are off. */
export function nextReadText(
  sources: readonly Source[],
  now: Date,
): string | null {
  const times = sources.flatMap(({ enabled, nextRunAt }) =>
    enabled && nextRunAt !== null ? Date.parse(nextRunAt) : [],
  );
  if (times.length === 0) return null;
  const next = new Date(Math.min(...times));
  const when = next <= now ? 'en unos minutos' : dayAndHourText(next, now);
  return `La próxima lectura es ${when}.`;
}
