import {
  dateText,
  daysBetween,
  monthsBetween,
} from '../../shared/domain/la-paz-time';
import type { Job, Opening } from './opening';

export interface Closing {
  text: string;
  /** It closes in 3 days or less. */
  isUrgent: boolean;
}

type WithClosing = Pick<Opening, 'closesAt' | 'status'>;
type WithPosted = Pick<Opening, 'postedAt'>;

const URGENT_DAYS = 3;
/** Later than this, a date is clearer than a number of days. */
const COUNTED_DAYS = 7;

/** Published this many days ago or less, it is recent. */
const RECENT_DAYS = 7;
/** From here on, the age is in months. */
const MONTH_DAYS = 30;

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

/**
 * When a job was published: the oldest known date of its postings, because it
 * is not newer when another site publishes it later. Null when none says it.
 */
export function oldestPostedAt({
  opening,
  sameJob,
}: Pick<Job, 'opening' | 'sameJob'>): string | null {
  const known = [opening, ...sameJob].flatMap(({ postedAt }) => postedAt ?? []);
  // All of them are in UTC, so the first one as a text is the oldest.
  return known.toSorted()[0] ?? null;
}

/** Whether it was published in the last days, by the date of its site. */
export function isRecent({ postedAt }: WithPosted, now: Date): boolean {
  return postedAt !== null && daysSince(new Date(postedAt), now) <= RECENT_DAYS;
}

/** How long ago it was published. */
export function ageText({ postedAt }: WithPosted, now: Date): string {
  return postedAt === null
    ? 'No dice cuándo se publicó'
    : `Publicada ${agoText(new Date(postedAt), now)}`;
}

/** `ageText` with the exact date, unless it is still to come. */
export function postedText(opening: WithPosted, now: Date): string {
  const text = ageText(opening, now);
  if (opening.postedAt === null) return text;
  const postedAt = new Date(opening.postedAt);
  if (daysBetween(now, postedAt) > 0) return text;
  return `${text}, el ${dateText(postedAt, now)}`;
}

/** What is known of one without a publication date. Empty with one. */
export function foundText(
  { postedAt, firstSeenAt }: Pick<Opening, 'postedAt' | 'firstSeenAt'>,
  now: Date,
): string {
  if (postedAt !== null) return '';
  return `La encontramos el ${dateText(new Date(firstSeenAt), now)}`;
}

/** A date in the future counts as today. */
function daysSince(date: Date, now: Date): number {
  return Math.max(0, daysBetween(date, now));
}

function agoText(date: Date, now: Date): string {
  const days = daysSince(date, now);
  if (days === 0) return 'hoy';
  if (days === 1) return 'ayer';
  if (days < MONTH_DAYS) return `hace ${days} días`;
  const months = monthsBetween(date, now);
  if (months >= 12) return 'hace más de 1 año';
  // 30 days can be less than a month of the calendar.
  return months <= 1 ? 'hace 1 mes' : `hace ${months} meses`;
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
