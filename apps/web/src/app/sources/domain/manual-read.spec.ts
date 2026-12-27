import { describe, expect, it } from 'vitest';
import { aRun, aSource } from '../../../testing/sources';
import { refusalText, resultText, whyNotNow } from './manual-read';

const now = new Date('2026-12-26T20:00:00.000Z');
const readAt = (finishedAt: string) =>
  aSource({ lastRun: aRun({ finishedAt }) });

describe('whyNotNow', () => {
  const why = (source = aSource(), others = [aSource({ id: 'otra' })]) =>
    whyNotNow(source, [source, ...others], now);

  it('lets read one that is on', () => {
    expect(why()).toBeNull();
    expect(why(aSource({ lastRun: null }))).toBeNull();
  });

  it.each([
    ['2026-12-26T20:00:00.000Z', 'Podés repetirla en 15 min'],
    ['2026-12-26T19:59:59.000Z', 'Podés repetirla en 15 min'],
    ['2026-12-26T19:50:30.000Z', 'Podés repetirla en 6 min'],
    ['2026-12-26T19:45:00.001Z', 'Podés repetirla en 1 min'],
    ['2026-12-26T19:45:00.000Z', null],
    ['2026-12-26T19:00:00.000Z', null],
  ])('waits 15 minutes after a read that ended at %s', (finishedAt, text) => {
    expect(why(readAt(finishedAt))).toBe(text);
  });

  it('waits after a failed read too', () => {
    const lastRun = aRun({
      status: 'failed',
      finishedAt: '2026-12-26T19:55:00.000Z',
    });
    expect(why(aSource({ lastRun }))).toBe('Podés repetirla en 10 min');
  });

  it('reads one at a time', () => {
    expect(why(aSource({ isRunning: true }))).toBe('Puede tardar un minuto');
    expect(why(aSource(), [aSource({ id: 'otra', isRunning: true })])).toBe(
      'Esperá a que termine la otra',
    );
  });

  it('needs it on, first of all', () => {
    const off = aSource({ enabled: false, nextRunAt: null });
    expect(why(off, [aSource({ id: 'otra', isRunning: true })])).toBe(
      'Prendela para leerla. Sus vacantes siguen guardadas',
    );
  });

  it('knows when the API has every read turned off', () => {
    expect(why(aSource({ nextRunAt: null }))).toBe(
      'La API tiene las lecturas apagadas',
    );
  });
});

describe('refusalText', () => {
  it.each([
    [
      409,
      null,
      'Ahora no se puede leer: hay otra lectura en curso, o está apagada.',
    ],
    [429, 540, 'Se leyó hace poco. Podés repetirla en 9 min.'],
    [429, 541, 'Se leyó hace poco. Podés repetirla en 10 min.'],
    [429, null, 'Se leyó hace poco. Podés repetirla en unos minutos.'],
    [502, null, 'No se pudo empezar la lectura. Probá de nuevo.'],
  ])('%s with %s is "%s"', (status, seconds, text) => {
    expect(refusalText(status, seconds)).toBe(text);
  });
});

describe('resultText', () => {
  const before = '2026-12-26T15:00:00.000Z';
  it.each([
    [aRun({ added: 0 }), 'empleos.example: leída, sin vacantes nuevas'],
    [
      aRun({ added: 1 }),
      'empleos.example: leída, 1 vacante nueva de todo tipo',
    ],
    [
      aRun({ added: 4 }),
      'empleos.example: leída, 4 vacantes nuevas de todo tipo',
    ],
    [
      aRun({ status: 'empty', added: 0 }),
      'empleos.example: leída, pero no mostró ninguna vacante',
    ],
    [aRun({ status: 'failed' }), 'empleos.example: no se pudo leer'],
  ])('case %# is "%s"', (lastRun, text) => {
    expect(resultText(aSource({ lastRun }), before)).toBe(text);
  });

  it('does not take the run of before as the result', () => {
    const lastRun = aRun({ finishedAt: before });
    expect(resultText(aSource({ lastRun }), before)).toBe(
      'empleos.example: no se pudo leer',
    );
    expect(resultText(aSource({ lastRun: null }), null)).toBe(
      'empleos.example: no se pudo leer',
    );
  });
});
