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
