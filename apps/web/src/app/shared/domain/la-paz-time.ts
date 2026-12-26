const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');

/** Bolivia is always 4 hours behind UTC, without summer time. */
const BOLIVIA_OFFSET_MS = -4 * 60 * 60 * 1000;

/** The days from one date to another on the calendar of Bolivia. */
export function daysBetween(from: Date, to: Date): number {
  return dayNumber(to) - dayNumber(from);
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

function dayNumber(date: Date): number {
  return Math.floor(inBolivia(date).getTime() / DAY_MS);
}

/** A date whose UTC fields are the ones of a clock in Bolivia. */
function inBolivia(date: Date): Date {
  return new Date(date.getTime() + BOLIVIA_OFFSET_MS);
}
