import { describe, expect, it } from 'vitest';
import { toClosingDay, toShortDay } from './la-paz-time.js';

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
