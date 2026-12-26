import { describe, expect, it } from 'vitest';
import { aRun, aSource } from '../../../testing/sources';
import {
  lastRunText,
  nextRunText,
  sourceState,
  summaryText,
} from './source-state';

/** The 26th at 16:00 in Bolivia. */
const now = new Date('2026-12-26T20:00:00.000Z');
const failed = aRun({ status: 'failed' });
const empty = aRun({ status: 'empty' });

describe('sourceState', () => {
  const textOf = (changes: Parameters<typeof aSource>[0]) =>
    sourceState(aSource(changes), now);

  it('says that it works after a good read', () => {
    expect(textOf({})).toEqual({ kind: 'good', text: 'Funciona bien' });
  });

  it.each([
    ['2026-12-26T15:00:00.000Z', 'No responde desde las 11:00'],
    ['2026-12-25T23:00:00.000Z', 'No responde desde ayer a las 19:00'],
    ['2026-12-20T15:00:00.000Z', 'No responde desde el 20 dic'],
  ])('is down since %s as "%s"', (failingSince, text) => {
    expect(textOf({ failingSince, lastRun: failed })).toEqual({
      kind: 'down',
      text,
    });
  });

  it('tells a site without openings from one that does not answer', () => {
    expect(
      textOf({ failingSince: '2026-12-26T15:00:00.000Z', lastRun: empty }),
    ).toEqual({ kind: 'down', text: 'Sin vacantes desde las 11:00' });
  });

  it('does not say that it works after one bad read', () => {
    expect(textOf({ lastRun: failed })).toEqual({
      kind: 'doubtful',
      text: 'La última lectura falló',
    });
    expect(textOf({ lastRun: empty })).toEqual({
      kind: 'doubtful',
      text: 'La última vez no mostró vacantes',
    });
    expect(textOf({ lastRun: null })).toEqual({
      kind: 'doubtful',
      text: 'Todavía no se leyó',
    });
  });

  it('is off or being read, whatever happened before', () => {
    const failingSince = '2026-12-26T15:00:00.000Z';
    expect(textOf({ enabled: false, lastRun: failed })).toEqual({
      kind: 'off',
      text: 'Apagada',
    });
    expect(textOf({ isRunning: true, failingSince })).toEqual({
      kind: 'reading',
      text: 'Leyendo ahora',
    });
  });
});

describe('summaryText', () => {
  const down = aSource({ failingSince: '2026-12-26T15:00:00.000Z' });
  it.each([
    [[aSource()], 'Todo en orden', false],
    [[aSource(), down], '1 con problemas', true],
    [[down, down], '2 con problemas', true],
    [[aSource({ enabled: false })], 'Todo apagado', false],
    [[{ ...down, enabled: false }, aSource()], 'Todo en orden', false],
  ])('case %# is "%s"', (sources, text, hasProblems) => {
    expect(summaryText(sources)).toEqual({ text, hasProblems });
  });
});

describe('lastRunText', () => {
  it.each([
    ['2026-12-26T19:59:30.000Z', 'Recién'],
    ['2026-12-26T19:00:00.000Z', '15:00'],
    ['2026-12-25T23:00:00.000Z', 'Ayer, 19:00'],
    ['2026-12-20T11:05:00.000Z', '20 dic, 7:05'],
  ])('%s is "%s"', (finishedAt, text) => {
    expect(lastRunText(aSource({ lastRun: aRun({ finishedAt }) }), now)).toBe(
      text,
    );
  });

  it('says when it never was', () => {
    expect(lastRunText(aSource({ lastRun: null }), now)).toBe('Nunca');
  });
});

describe('nextRunText', () => {
  it.each([
    ['2026-12-26T23:00:00.000Z', '19:00'],
    ['2026-12-27T11:00:00.000Z', 'Mañana, 7:00'],
    ['2026-12-28T11:00:00.000Z', '28 dic, 7:00'],
    ['2026-12-26T20:00:00.000Z', 'En unos minutos'],
    [null, 'Sin programar'],
  ])('%s is "%s"', (nextRunAt, text) => {
    expect(nextRunText(aSource({ nextRunAt }), now)).toBe(text);
  });
});
