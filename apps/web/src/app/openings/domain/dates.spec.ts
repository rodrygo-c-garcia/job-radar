import { describe, expect, it } from 'vitest';
import {
  closingOf,
  closingTag,
  daysToClose,
  hasClosed,
  postedText,
} from './dates';

/** The 26th at 15:00 in Bolivia. */
const now = new Date('2026-12-26T19:00:00.000Z');

const closing = (closesAt: string | null, at = now) =>
  closingOf({ closesAt, status: 'open' }, at);

describe('closingOf', () => {
  it.each([
    ['2026-12-27T03:59:59.000Z', 'Cierra hoy', true],
    ['2026-12-28T03:59:59.000Z', 'Cierra mañana', true],
    ['2026-12-29T03:59:59.000Z', 'Cierra en 2 días', true],
    ['2026-12-30T03:59:59.000Z', 'Cierra en 3 días', true],
    ['2026-12-31T03:59:59.000Z', 'Cierra en 4 días', false],
    ['2027-01-03T03:59:59.000Z', 'Cierra en 7 días', false],
    ['2027-01-04T03:59:59.000Z', 'Cierra el 3 ene 2027', false],
    [null, 'Sin fecha de cierre', false],
  ])('%s is "%s"', (closesAt, text, isUrgent) => {
    expect(closing(closesAt)).toEqual({ text, isUrgent });
  });

  it('leaves out the year when it is the current one', () => {
    const january = new Date('2027-01-05T12:00:00.000Z');
    expect(closing('2027-01-23T03:59:59.000Z', january).text).toBe(
      'Cierra el 22 ene',
    );
  });

  it('counts the days of Bolivia, not the ones of UTC', () => {
    // Already the 27th in UTC, still the 26th in La Paz.
    const night = new Date('2026-12-27T02:00:00.000Z');
    expect(closing('2026-12-27T03:59:59.000Z', night).text).toBe('Cierra hoy');
    expect(closing('2026-12-27T04:00:00.000Z', night).text).toBe(
      'Cierra mañana',
    );
  });

  it('is closed by its status or once its date has passed', () => {
    const closed = { text: 'Cerrada', isUrgent: false };
    const later = '2027-01-23T03:59:59.000Z';
    expect(closingOf({ closesAt: later, status: 'closed' }, now)).toEqual(
      closed,
    );
    expect(closing('2026-12-26T18:59:59.000Z')).toEqual(closed);
    expect(hasClosed({ closesAt: null, status: 'open' }, now)).toBe(false);
  });
});

describe('closingTag', () => {
  const tag = (closesAt: string | null) =>
    closingTag({ closesAt, status: 'open' }, now);

  it.each([
    ['2026-12-27T03:59:59.000Z', 'Hoy', true],
    ['2026-12-28T03:59:59.000Z', 'Mañana', true],
    ['2026-12-29T03:59:59.000Z', '2 días', true],
    ['2026-12-30T03:59:59.000Z', '3 días', true],
    ['2026-12-31T03:59:59.000Z', '4 días', false],
    ['2027-01-03T03:59:59.000Z', '7 días', false],
    // It is always near, so the year would only make it longer.
    ['2027-01-05T03:59:59.000Z', '4 ene', false],
  ])('%s is "%s"', (closesAt, text, isUrgent) => {
    expect(tag(closesAt)).toEqual({ text, isUrgent });
  });

  it('is not there without a closing ahead', () => {
    expect(tag(null)).toBeNull();
    expect(tag('2026-12-20T03:59:59.000Z')).toBeNull();
  });
});

describe('daysToClose', () => {
  it('counts the days of Bolivia, or is null without a closing ahead', () => {
    const at = (closesAt: string | null, status: 'open' | 'closed' = 'open') =>
      daysToClose({ closesAt, status }, now);
    expect(at('2026-12-27T03:59:59.000Z')).toBe(0);
    expect(at('2026-12-27T04:00:00.000Z')).toBe(1);
    expect(at(null)).toBeNull();
    expect(at('2026-12-26T18:59:59.000Z')).toBeNull();
    expect(at('2027-01-27T03:59:59.000Z', 'closed')).toBeNull();
  });
});

describe('postedText', () => {
  it('uses the day of Bolivia, with the year only when it is another', () => {
    expect(postedText('2026-12-03T02:00:00.000Z', now)).toBe(
      'Publicada el 2 dic',
    );
    expect(postedText('2025-05-12T19:16:00.000Z', now)).toBe(
      'Publicada el 12 may 2025',
    );
  });
});
