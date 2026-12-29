import { describe, expect, it } from 'vitest';
import { toClosingDay, toPostedDay, toShortDay } from './la-paz-time.js';

const NOW = new Date('2026-12-26T10:00:00-04:00');

describe('toShortDay', () => {
  it('has the year only when it is more than half a year away', () => {
    const day = (date: string) => toShortDay(new Date(date), NOW);
    expect(day('2026-12-22T12:00:00-04:00')).toBe('22/12');
    expect(day('2027-01-22T12:00:00-04:00')).toBe('22/01');
    expect(day('2027-04-30T12:00:00-04:00')).toBe('30/04');
    expect(day('2026-05-12T12:00:00-04:00')).toBe('12/05/2026');
    expect(day('2027-11-06T12:00:00-04:00')).toBe('06/11/2027');
  });

  it('takes the day of La Paz, not the one of UTC', () => {
    // 31 December in La Paz, which is 4 hours behind UTC.
    expect(toShortDay(new Date('2027-01-01T03:59:59Z'), NOW)).toBe('31/12');
    expect(toShortDay(new Date('2027-01-01T04:00:00Z'), NOW)).toBe('01/01');
  });
});

describe('toClosingDay', () => {
  it.each([
    ['2026-12-26T23:59:59-04:00', '26/12', 0],
    ['2026-12-27T00:00:00-04:00', '27/12', 1],
    ['2026-12-29T23:59:59-04:00', '29/12', 3],
    ['2027-01-22T00:00:00-04:00', '22/01', 27],
  ])('counts the days until %s, whatever the hour', (date, on, daysLeft) => {
    for (const hour of ['00:00:00', '10:00:00', '23:59:59']) {
      const now = new Date(`2026-12-26T${hour}-04:00`);
      expect(toClosingDay(new Date(date), now)).toEqual({ on, daysLeft });
    }
  });
});

/** The panel has the same cases, in its dates.spec.ts. */
describe('toPostedDay', () => {
  /** The 26th at 15:00 in La Paz. */
  const now = new Date('2026-12-26T19:00:00Z');
  /** The end or the start of a day in La Paz, whatever the one of UTC. */
  const endOf = (day: string) => new Date(`${day}T23:59:59.000-04:00`);
  const startOf = (day: string) => new Date(`${day}T00:00:00.000-04:00`);

  it.each([
    [endOf('2026-12-26'), 'hoy'],
    [startOf('2026-12-26'), 'hoy'],
    // Already the 26th in UTC.
    [endOf('2026-12-25'), 'ayer'],
    [endOf('2026-12-24'), 'hace 2 días'],
    [startOf('2026-12-21'), 'hace 5 días'],
    [startOf('2026-12-19'), 'hace 7 días'],
    [endOf('2026-12-18'), 'hace 8 días'],
    [startOf('2026-11-27'), 'hace 29 días'],
    [endOf('2026-11-26'), 'hace 1 mes'],
    [startOf('2026-10-27'), 'hace 1 mes'],
    [endOf('2026-10-26'), 'hace 2 meses'],
    [startOf('2025-12-27'), 'hace 11 meses'],
    [endOf('2025-12-26'), 'hace más de 1 año'],
    [startOf('2023-01-01'), 'hace más de 1 año'],
    [new Date('2027-02-01T12:00:00Z'), 'hoy'],
  ])('%s is "%s"', (date, ago) => {
    expect(toPostedDay(date, now).ago).toBe(ago);
  });

  it('says 1 month from 30 days, also when the month has 31', () => {
    const at = (today: string) =>
      toPostedDay(startOf('2026-12-01'), startOf(today)).ago;
    expect(at('2026-12-30')).toBe('hace 29 días');
    expect(at('2026-12-31')).toBe('hace 1 mes');
  });

  it('is recent for 7 calendar days of La Paz, whatever the hour', () => {
    for (const date of [startOf('2026-12-21'), endOf('2026-12-21')]) {
      const at = (today: Date) => toPostedDay(date, today).isRecent;
      expect(at(startOf('2026-12-28'))).toBe(true);
      expect(at(endOf('2026-12-28'))).toBe(true);
      expect(at(startOf('2026-12-29'))).toBe(false);
    }
    expect(toPostedDay(new Date('2027-02-01T12:00:00Z'), now).isRecent).toBe(
      true,
    );
  });

  it.each([
    [endOf('2026-12-24'), '24/12'],
    [new Date('2026-11-24T15:00:00Z'), '24/11'],
    // Still the 2nd in La Paz.
    [new Date('2026-12-03T02:00:00Z'), '02/12'],
    [new Date('2025-05-12T19:16:00Z'), '12/05/2025'],
    // The words already say which day it is.
    [startOf('2026-12-26'), null],
    [startOf('2026-12-25'), null],
    // A day ahead would deny that it is of today.
    [new Date('2027-02-01T12:00:00Z'), null],
  ])('has the day of %s as %s', (date, on) => {
    expect(toPostedDay(date, now).on).toBe(on);
  });
});
