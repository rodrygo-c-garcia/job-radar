import { describe, expect, it } from 'vitest';
import { aJob, aTwin } from '../../../testing/openings';
import {
  ageText,
  closingOf,
  closingTag,
  daysToClose,
  foundText,
  hasClosed,
  isRecent,
  oldestPostedAt,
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

/** The end or the start of a day in Bolivia, whatever the one of UTC. */
const endOf = (day: string) => `${day}T23:59:59.000-04:00`;
const startOf = (day: string) => `${day}T00:00:00.000-04:00`;

describe('isRecent', () => {
  it('has 7 calendar days of Bolivia, whatever the hour', () => {
    const at = (postedAt: string | null, today: string) =>
      isRecent({ postedAt }, new Date(today));
    for (const postedAt of [startOf('2026-12-21'), endOf('2026-12-21')]) {
      expect(at(postedAt, startOf('2026-12-28'))).toBe(true);
      expect(at(postedAt, endOf('2026-12-28'))).toBe(true);
      expect(at(postedAt, startOf('2026-12-29'))).toBe(false);
    }
  });

  it('takes a date in the future for today, and none for not recent', () => {
    expect(isRecent({ postedAt: '2027-02-01T12:00:00.000Z' }, now)).toBe(true);
    expect(isRecent({ postedAt: null }, now)).toBe(false);
  });
});

describe('oldestPostedAt', () => {
  const [old, recent] = [
    '2026-11-24T15:00:00.000Z',
    '2026-12-26T15:00:00.000Z',
  ];

  it.each([
    [recent, [], recent],
    [recent, [old], old],
    [old, [recent], old],
    [null, [recent, null, old], old],
    [old, [null], old],
    [null, [null], null],
    [null, [], null],
  ])('of %s and %j is %s', (postedAt, others, oldest) => {
    const sameJob = others.map((one, id) => aTwin(id + 2, { postedAt: one }));
    const job = aJob(1, 90, { postedAt }, { sameJob });
    expect(oldestPostedAt(job)).toBe(oldest);
  });
});

describe('ageText', () => {
  it.each([
    [endOf('2026-12-26'), 'Publicada hoy'],
    [startOf('2026-12-26'), 'Publicada hoy'],
    // Already the 26th in UTC.
    [endOf('2026-12-25'), 'Publicada ayer'],
    [endOf('2026-12-24'), 'Publicada hace 2 días'],
    [startOf('2026-12-21'), 'Publicada hace 5 días'],
    [startOf('2026-12-19'), 'Publicada hace 7 días'],
    [endOf('2026-12-18'), 'Publicada hace 8 días'],
    [startOf('2026-11-27'), 'Publicada hace 29 días'],
    [endOf('2026-11-26'), 'Publicada hace 1 mes'],
    [startOf('2026-10-27'), 'Publicada hace 1 mes'],
    [endOf('2026-10-26'), 'Publicada hace 2 meses'],
    [startOf('2025-12-27'), 'Publicada hace 11 meses'],
    [endOf('2025-12-26'), 'Publicada hace más de 1 año'],
    [startOf('2023-01-01'), 'Publicada hace más de 1 año'],
    ['2027-02-01T12:00:00.000Z', 'Publicada hoy'],
    [null, 'No dice cuándo se publicó'],
  ])('%s is "%s"', (postedAt, text) => {
    expect(ageText({ postedAt }, now)).toBe(text);
  });

  it('says 1 month from 30 days, also when the month has 31', () => {
    const at = (today: string) =>
      ageText({ postedAt: startOf('2026-12-01') }, new Date(startOf(today)));
    expect(at('2026-12-30')).toBe('Publicada hace 29 días');
    expect(at('2026-12-31')).toBe('Publicada hace 1 mes');
  });
});

describe('postedText', () => {
  it.each([
    ['2026-11-24T15:00:00.000Z', 'Publicada hace 1 mes, el 24 nov'],
    ['2026-12-26T12:00:00.000Z', 'Publicada hoy, el 26 dic'],
    // Still the 2nd in Bolivia.
    ['2026-12-03T02:00:00.000Z', 'Publicada hace 24 días, el 2 dic'],
    ['2025-05-12T19:16:00.000Z', 'Publicada hace más de 1 año, el 12 may 2025'],
    // A day ahead would deny that it is of today.
    ['2027-02-01T12:00:00.000Z', 'Publicada hoy'],
    [null, 'No dice cuándo se publicó'],
  ])('%s is "%s"', (postedAt, text) => {
    expect(postedText({ postedAt }, now)).toBe(text);
  });
});

describe('foundText', () => {
  it('says the day it was found only without a publication date', () => {
    const firstSeenAt = '2026-12-27T02:00:00.000Z';
    expect(foundText({ postedAt: null, firstSeenAt }, now)).toBe(
      'La encontramos el 26 dic',
    );
    expect(foundText({ postedAt: firstSeenAt, firstSeenAt }, now)).toBe('');
  });
});
