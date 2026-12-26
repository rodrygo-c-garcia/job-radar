import { dateText, daysBetween } from '../../shared/domain/la-paz-time';
import type { Opening } from './opening';

export interface Closing {
  text: string;
  /** It closes in 3 days or less. */
  isUrgent: boolean;
}

type WithClosing = Pick<Opening, 'closesAt' | 'status'>;

const URGENT_DAYS = 3;
/** Later than this, a date is clearer than a number of days. */
const COUNTED_DAYS = 7;

/** The API marks it as closed only when it visits the source again. */
export function hasClosed(
  { closesAt, status }: WithClosing,
  now: Date,
): boolean {
  if (status === 'closed') return true;
  return closesAt !== null && Date.parse(closesAt) < now.getTime();
}

/** Null when it has closed or does not say when it will. */
export function daysToClose(opening: WithClosing, now: Date): number | null {
  if (opening.closesAt === null || hasClosed(opening, now)) return null;
  return daysBetween(now, new Date(opening.closesAt));
}

export function closingOf(opening: WithClosing, now: Date): Closing {
  if (hasClosed(opening, now)) return { text: 'Cerrada', isUrgent: false };
  const days = daysToClose(opening, now);
  if (opening.closesAt === null || days === null) {
    return { text: 'Sin fecha de cierre', isUrgent: false };
  }
  return {
    text: textOf(days, new Date(opening.closesAt), now),
    isUrgent: days <= URGENT_DAYS,
  };
}

/** As short as it can be, for a job that closes in a few days. */
export function closingTag(opening: WithClosing, now: Date): Closing | null {
  const days = daysToClose(opening, now);
  if (opening.closesAt === null || days === null) return null;
  const closesAt = new Date(opening.closesAt);
  return { text: tagText(days, closesAt), isUrgent: days <= URGENT_DAYS };
}

export function postedText(postedAt: string, now: Date): string {
  return `Publicada el ${dateText(new Date(postedAt), now)}`;
}

function tagText(days: number, closesAt: Date): string {
  if (days === 0) return 'Hoy';
  if (days === 1) return 'Mañana';
  // Compared with itself, it is always of the current year.
  return days <= COUNTED_DAYS ? `${days} días` : dateText(closesAt, closesAt);
}

function textOf(days: number, closesAt: Date, now: Date): string {
  if (days === 0) return 'Cierra hoy';
  if (days === 1) return 'Cierra mañana';
  if (days <= COUNTED_DAYS) return `Cierra en ${days} días`;
  return `Cierra el ${dateText(closesAt, now)}`;
}
