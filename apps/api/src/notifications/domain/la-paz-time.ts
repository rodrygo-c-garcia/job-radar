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

/** Days in a row have numbers in a row. */
function dayNumber(date: Date): number {
  const [day = 0, month = 0, year = 0] = toDay(date).split('/').map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}
