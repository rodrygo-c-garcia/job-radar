import { describe, expect, it } from 'vitest';
import { aRun, aSource } from '../../../testing/sources';
import { numbersOf } from './source-numbers';

describe('numbersOf', () => {
  const jobs = (software: number, fits: number) => ({ software, fits });
  const textsOf = (...args: Parameters<typeof numbersOf>) => {
    const { headline, steps } = numbersOf(...args);
    return [headline, steps.map(({ count, label }) => `${count} ${label}`)];
  };
  const published = (found: number) => aSource({ lastRun: aRun({ found }) });

  it.each([
    [
      32,
      jobs(3, 2),
      '2 encajan con tu CV',
      ['32 publicadas', '3 de software en tus lugares'],
    ],
    [
      1,
      jobs(1, 1),
      '1 encaja con tu CV',
      ['1 publicada', '1 de software en tus lugares'],
    ],
    [
      0,
      jobs(0, 0),
      'Ninguna para vos por ahora',
      ['0 publicadas', '0 de software en tus lugares'],
    ],
  ])('says where the number comes from, with %i', (found, one, text, path) => {
    expect(textsOf(published(found), one)).toEqual([text, path]);
  });

  it.each([
    ['failed', aRun({ status: 'failed', found: 0 })],
    ['suspicious', aRun({ status: 'empty', found: 0 })],
  ])('keeps what is stored after a %s read', (_, lastRun) => {
    expect(textsOf(aSource({ lastRun }), jobs(3, 1))).toEqual([
      '1 encaja con tu CV',
      ['3 de software en tus lugares'],
    ]);
  });

  it.each([
    ['failed', aRun({ status: 'failed', found: 0 })],
    ['missing', null],
  ])('does not invent a zero with a %s read', (_, lastRun) => {
    expect(textsOf(aSource({ lastRun }), jobs(0, 0))).toEqual([null, []]);
  });

  it('says only what the site published when the rest is not known', () => {
    expect(textsOf(published(32), null)).toEqual([null, ['32 publicadas']]);
  });

  it('says that the ones of other countries are remote and in Spanish', () => {
    for (const country of ['CL', null]) {
      const source = aSource({ country, lastRun: aRun({ found: 9 }) });
      expect(textsOf(source, jobs(2, 1))[1]).toEqual([
        '9 publicadas',
        '2 de software, en español y remotas',
      ]);
    }
  });
});
