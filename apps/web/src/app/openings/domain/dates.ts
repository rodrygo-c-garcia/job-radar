import type { Opening } from './opening';

export interface Closing {
  text: string;
  /** It closes in 3 days or less. */
  isUrgent: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const URGENT_DAYS = 3;
/** Later than this, a date is clearer than a number of days. */
const COUNTED_DAYS = 7;
const MONTHS = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');

/** Bolivia is always 4 hours behind UTC, without summer time. */
const BOLIVIA_OFFSET_MS = -4 * 60 * 60 * 1000;

/** The API marks it as closed only when it visits the source again. */
export function hasClosed(
  { closesAt, status }: Pick<Opening, 'closesAt' | 'status'>,
  now: Date,
): boolean {
  if (status === 'closed') return true;
  return closesAt !== null && Date.parse(closesAt) < now.getTime();
}

export function closingOf(
  opening: Pick<Opening, 'closesAt' | 'status'>,
  now: Date,
): Closing {
  if (hasClosed(opening, now)) return { text: 'Cerrada', isUrgent: false };
  if (opening.closesAt === null) {
    return { text: 'Sin fecha de cierre', isUrgent: false };
  }
  const closesAt = new Date(opening.closesAt);
  const days = dayNumber(closesAt) - dayNumber(now);
  return { text: textOf(days, closesAt, now), isUrgent: days <= URGENT_DAYS };
}

export function postedText(postedAt: string, now: Date): string {
  return `Publicada el ${dateText(new Date(postedAt), now)}`;
}

function textOf(days: number, closesAt: Date, now: Date): string {
  if (days === 0) return 'Cierra hoy';
  if (days === 1) return 'Cierra mañana';
  if (days <= COUNTED_DAYS) return `Cierra en ${days} días`;
  return `Cierra el ${dateText(closesAt, now)}`;
}

/** "22 ene", with the year only when it is not the current one. */
function dateText(date: Date, now: Date): string {
  const local = inBolivia(date);
  const text = `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]}`;
  const year = local.getUTCFullYear();
  return year === inBolivia(now).getUTCFullYear() ? text : `${text} ${year}`;
}

function dayNumber(date: Date): number {
  return Math.floor(inBolivia(date).getTime() / DAY_MS);
}

/** A date whose UTC fields are the ones of a clock in Bolivia. */
function inBolivia(date: Date): Date {
  return new Date(date.getTime() + BOLIVIA_OFFSET_MS);
}
