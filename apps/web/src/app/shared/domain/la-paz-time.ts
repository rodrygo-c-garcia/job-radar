const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');

/** Bolivia is always 4 hours behind UTC, without summer time. */
const BOLIVIA_OFFSET_MS = -4 * 60 * 60 * 1000;

/** The days from one date to another on the calendar of Bolivia. */
export function daysBetween(from: Date, to: Date): number {
  return dayNumber(to) - dayNumber(from);
}

/** The whole months from one date to a later one on that calendar. */
export function monthsBetween(from: Date, to: Date): number {
  const [start, end] = [inBolivia(from), inBolivia(to)];
  const months =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    end.getUTCMonth() -
    start.getUTCMonth();
  return end.getUTCDate() < start.getUTCDate() ? months - 1 : months;
}

/** "22 ene", with the year only when it is not the current one. */
export function dateText(date: Date, now: Date): string {
  const local = inBolivia(date);
  const text = `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]}`;
  const year = local.getUTCFullYear();
  return year === inBolivia(now).getUTCFullYear() ? text : `${text} ${year}`;
}

/** "7:05", of 24 hours. */
export function hourText(date: Date): string {
  const local = inBolivia(date);
  const minutes = String(local.getUTCMinutes()).padStart(2, '0');
  return `${local.getUTCHours()}:${minutes}`;
}

/** "hoy", "ayer", "mañana" or "el 22 ene". */
export function dayText(date: Date, now: Date): string {
  switch (daysBetween(now, date)) {
    case 0:
      return 'hoy';
    case -1:
      return 'ayer';
    case 1:
      return 'mañana';
    default:
      return `el ${dateText(date, now)}`;
  }
}

/** "hoy a las 7:05", or with the other days of `dayText`. */
export function dayAndHourText(date: Date, now: Date): string {
  return `${dayText(date, now)} a las ${hourText(date)}`;
}

function dayNumber(date: Date): number {
  return Math.floor(inBolivia(date).getTime() / DAY_MS);
}

/** A date whose UTC fields are the ones of a clock in Bolivia. */
function inBolivia(date: Date): Date {
  return new Date(date.getTime() + BOLIVIA_OFFSET_MS);
}
