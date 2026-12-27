import { describe, expect, it } from 'vitest';
import { aRun, aSource } from '../../../testing/sources';
import { sourceState, summaryText } from './source-state';

/** The 26th at 16:00 in Bolivia. */
const now = new Date('2026-12-26T20:00:00.000Z');
const failed = aRun({ status: 'failed' });
const empty = aRun({ status: 'empty' });

describe('sourceState', () => {
  const stateOf = (changes: Parameters<typeof aSource>[0]) =>
    sourceState(aSource(changes), now);

  it.each([
    ['2026-12-26T19:59:30.000Z', 'Funciona bien, leída recién'],
    ['2026-12-26T19:00:00.000Z', 'Funciona bien, leída a las 15:00'],
    ['2026-12-25T23:00:00.000Z', 'Funciona bien, leída ayer a las 19:00'],
    ['2026-12-20T11:05:00.000Z', 'Funciona bien, leída el 20 dic a las 7:05'],
  ])('says that it works, and when it was read: %s', (finishedAt, text) => {
    expect(stateOf({ lastRun: aRun({ finishedAt }) })).toEqual({
      kind: 'good',
      text,
    });
  });

  it.each([
    ['2026-12-26T15:00:00.000Z', 'desde las 11:00'],
    ['2026-12-25T23:00:00.000Z', 'desde ayer a las 19:00'],
    ['2026-12-20T15:00:00.000Z', 'desde el 20 dic'],
  ])('is down since %s as "%s"', (failingSince, since) => {
    expect(stateOf({ failingSince, lastRun: failed })).toEqual({
      kind: 'down',
      text: `No responde ${since}, último intento a las 15:00`,
    });
  });

  it('tells a site without openings from one that does not answer', () => {
    expect(
      stateOf({ failingSince: '2026-12-26T15:00:00.000Z', lastRun: empty }),
    ).toEqual({
      kind: 'down',
      text: 'Sin vacantes desde las 11:00, leída a las 15:00',
    });
  });

  it('does not say that it works after one bad read', () => {
    expect(stateOf({ lastRun: failed })).toEqual({
      kind: 'doubtful',
      text: 'La última lectura falló a las 15:00',
    });
    expect(stateOf({ lastRun: empty })).toEqual({
      kind: 'doubtful',
      text: 'No mostró vacantes, leída a las 15:00',
    });
    expect(stateOf({ lastRun: null })).toEqual({
      kind: 'doubtful',
      text: 'Todavía no se leyó',
    });
  });

  it.each([
    [aRun(), 'Apagada, leída por última vez a las 15:00'],
    [failed, 'Apagada, la última lectura falló a las 15:00'],
    [null, 'Apagada, todavía no se leyó'],
  ])('is off, whatever happened before', (lastRun, text) => {
    expect(stateOf({ enabled: false, lastRun })).toEqual({ kind: 'off', text });
  });

  it('is being read, whatever happened before', () => {
    const failingSince = '2026-12-26T15:00:00.000Z';
    expect(stateOf({ isRunning: true, failingSince })).toEqual({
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
