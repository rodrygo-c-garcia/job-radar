// British English writes the days as DD/MM/YYYY in every version of Node.
const days = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/La_Paz',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const times = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/La_Paz',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
});

/** The day in La Paz, as DD/MM/YYYY. */
export function toDay(date: Date): string {
  return days.format(date);
}

/** The day and time in La Paz, as DD/MM/YYYY HH:MM. */
export function toDayAndTime(date: Date): string {
  return `${days.format(date)} ${times.format(date)}`;
}

/** Farther than this, a day without its year could be of another one. */
const NEAR_DAYS = 180;

/** The day in La Paz, as DD/MM, with the year only when it is far from `now`. */
export function toShortDay(date: Date, now: Date): string {
  const isNear = Math.abs(dayNumber(date) - dayNumber(now)) <= NEAR_DAYS;
  return isNear ? toDay(date).slice(0, 5) : toDay(date);
}

/** When an opening closes, seen from today. */
export interface ClosingDay {
  /** In La Paz, as `toShortDay` writes it. */
  on: string;
  /** 0 is today and 1 is tomorrow. */
  daysLeft: number;
}

export function toClosingDay(date: Date, now: Date): ClosingDay {
  return {
    on: toShortDay(date, now),
    daysLeft: dayNumber(date) - dayNumber(now),
  };
}

/** Published this many days ago or less, it is recent. */
const RECENT_DAYS = 7;
/** From here on, the age is in months. */
const MONTH_DAYS = 30;

/** When an opening was published, seen from today. */
export interface PostedDay {
  /** In words: "hoy", "hace 2 días", "hace 1 mes". */
  ago: string;
  /** As `toShortDay` writes it. Null when `ago` already says which day it is. */
  on: string | null;
  isRecent: boolean;
}

/**
 * In calendar days of La Paz. A date in the future counts as today. The panel
 * has the same words and limits in its `dates.ts`.
 */
export function toPostedDay(date: Date, now: Date): PostedDay {
  const daysAgo = Math.max(0, dayNumber(now) - dayNumber(date));
  return {
    ago: agoText(daysAgo, monthsBetween(date, now)),
    on: daysAgo > 1 ? toShortDay(date, now) : null,
    isRecent: daysAgo <= RECENT_DAYS,
  };
}

function agoText(days: number, months: number): string {
  if (days === 0) return 'hoy';
  if (days === 1) return 'ayer';
  if (days < MONTH_DAYS) return `hace ${days} días`;
  if (months >= 12) return 'hace más de 1 año';
  // 30 days can be less than a month of the calendar.
  return months <= 1 ? 'hace 1 mes' : `hace ${months} meses`;
}

/** The whole months from one date to a later one. */
function monthsBetween(from: Date, to: Date): number {
  const [start, end] = [dayParts(from), dayParts(to)];
  const months = (end.year - start.year) * 12 + end.month - start.month;
  return end.day < start.day ? months - 1 : months;
}

/** Days in a row have numbers in a row. */
function dayNumber(date: Date): number {
  const { day, month, year } = dayParts(date);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function dayParts(date: Date): { day: number; month: number; year: number } {
  const [day = 0, month = 0, year = 0] = toDay(date).split('/').map(Number);
  return { day, month, year };
}
