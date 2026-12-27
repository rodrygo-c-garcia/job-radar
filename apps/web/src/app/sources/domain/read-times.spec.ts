import { describe, expect, it } from 'vitest';
import { aRun, aSource } from '../../../testing/sources';
import {
  findNextRead,
  lastReadText,
  nextReadText,
  ownNextReadText,
} from './read-times';
import type { SourceRun } from './source';

/** The 26th at 16:00 in Bolivia. */
const now = new Date('2026-12-26T20:00:00.000Z');

const source = aSource;
const readAt = (finishedAt: string, status: SourceRun['status'] = 'ok') =>
  source({ lastRun: aRun({ status, finishedAt }) });

describe('lastReadText', () => {
  it.each([
    ['2026-12-26T19:05:00.000Z', 'Última búsqueda: hoy a las 15:05'],
    ['2026-12-26T11:00:00.000Z', 'Última búsqueda: hoy a las 7:00'],
    ['2026-12-26T03:59:00.000Z', 'Última búsqueda: ayer a las 23:59'],
    ['2026-12-24T23:00:00.000Z', 'Última búsqueda: 24 dic'],
  ])('%s is "%s"', (finishedAt, text) => {
    expect(lastReadText([readAt(finishedAt)], now)).toBe(text);
  });

  it('uses the most recent site that could be read', () => {
    const sources = [
      readAt('2026-12-26T15:00:00.000Z'),
      readAt('2026-12-26T19:00:00.000Z', 'empty'),
      readAt('2026-12-26T19:30:00.000Z', 'failed'),
    ];
    expect(lastReadText(sources, now)).toBe('Última búsqueda: hoy a las 15:00');
  });

  it('says nothing when no site was read', () => {
    expect(lastReadText([], now)).toBeNull();
    expect(lastReadText([source({ lastRun: null })], now)).toBeNull();
  });
});

describe('nextReadText', () => {
  it.each([
    ['2026-12-26T23:00:00.000Z', 'El radar vuelve a buscar hoy a las 19:00.'],
    ['2026-12-27T11:00:00.000Z', 'El radar vuelve a buscar mañana a las 7:00.'],
    ['2026-12-26T19:00:00.000Z', 'El radar vuelve a buscar en unos minutos.'],
    [
      '2026-12-28T11:00:00.000Z',
      'El radar vuelve a buscar el 28 dic a las 7:00.',
    ],
  ])('%s is "%s"', (nextRunAt, text) => {
    expect(nextReadText([source({ nextRunAt })], now)).toBe(text);
  });

  it('uses the first of the sites that are on', () => {
    const sources = [
      source({ nextRunAt: null, enabled: false }),
      source({ nextRunAt: '2026-12-27T11:00:00.000Z' }),
      source({ nextRunAt: '2026-12-26T23:00:00.000Z' }),
    ];
    expect(nextReadText(sources, now)).toContain('hoy a las 19:00');
  });

  it('says nothing when no site will be read', () => {
    expect(nextReadText([source({ nextRunAt: null })], now)).toBeNull();
    // Turned off just now, so the API has not said it yet.
    expect(nextReadText([source({ enabled: false })], now)).toBeNull();
  });
});

describe('findNextRead', () => {
  it.each([
    ['2026-12-26T23:00:00.000Z', 'hoy a las 19:00', 'en 3 h'],
    ['2026-12-26T20:21:30.000Z', 'hoy a las 16:21', 'en 22 min'],
    ['2026-12-26T21:20:00.000Z', 'hoy a las 17:20', 'en 1 h 20 min'],
    ['2026-12-26T20:59:30.000Z', 'hoy a las 16:59', 'en 1 h'],
    ['2026-12-26T19:00:00.000Z', 'en unos minutos', null],
  ])('%s is "%s", %s', (nextRunAt, when, left) => {
    expect(findNextRead([source({ nextRunAt })], now)).toEqual({ when, left });
  });
});

describe('ownNextReadText', () => {
  const tonight = source({ nextRunAt: '2026-12-26T23:00:00.000Z' });
  const tomorrow = source({ nextRunAt: '2026-12-27T11:00:00.000Z' });

  it('says nothing when it is the one of the page', () => {
    expect(ownNextReadText(tonight, [tonight, tonight], now)).toBeNull();
    const [one, other] = [
      '2026-12-26T19:00:00.000Z',
      '2026-12-26T18:00:00.000Z',
    ].map((nextRunAt) => source({ nextRunAt }));
    // Both are about to start.
    expect(ownNextReadText(one!, [one!, other!], now)).toBeNull();
  });

  it('says it when it is another one', () => {
    expect(ownNextReadText(tomorrow, [tonight, tomorrow], now)).toBe(
      'El radar vuelve a buscar mañana a las 7:00',
    );
  });

  it('says nothing when nobody will read it', () => {
    const off = source({ enabled: false });
    expect(ownNextReadText(off, [tomorrow, off], now)).toBeNull();
    const unknown = source({ nextRunAt: null });
    expect(ownNextReadText(unknown, [tomorrow, unknown], now)).toBeNull();
  });
});
