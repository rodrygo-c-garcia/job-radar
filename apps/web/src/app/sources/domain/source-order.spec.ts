import { describe, expect, it } from 'vitest';
import { aSource } from '../../../testing/sources';
import { orderSources } from './source-order';

const failingSince = '2026-12-26T15:00:00.000Z';

describe('orderSources', () => {
  const FITS: Record<string, number> = { few: 1, many: 3, same: 1, off: 5 };
  const orderOf = (sources: ReturnType<typeof aSource>[]) =>
    orderSources(sources, (id) => FITS[id] ?? 0).map(({ id }) => id);

  it('has the problems, then his jobs, then the rest, then the ones off', () => {
    expect(
      orderOf([
        aSource({ id: 'off', enabled: false }),
        aSource({ id: 'none' }),
        aSource({ id: 'few' }),
        aSource({ id: 'many' }),
        aSource({ id: 'down', failingSince }),
      ]),
    ).toEqual(['down', 'many', 'few', 'none', 'off']);
  });

  it('keeps the order of the API in each group', () => {
    expect(
      orderOf([
        aSource({ id: 'z' }),
        aSource({ id: 'same' }),
        aSource({ id: 'off-b', enabled: false }),
        aSource({ id: 'down-b', failingSince }),
        aSource({ id: 'few' }),
        // With jobs for him, but a problem has no order of its own.
        aSource({ id: 'many', failingSince }),
        aSource({ id: 'off', enabled: false }),
        aSource({ id: 'a' }),
      ]),
    ).toEqual(['down-b', 'many', 'same', 'few', 'z', 'a', 'off-b', 'off']);
  });

  it('does not take one that is off as a problem', () => {
    expect(
      orderOf([
        aSource({ id: 'off', enabled: false, failingSince }),
        aSource({ id: 'none' }),
      ]),
    ).toEqual(['none', 'off']);
  });

  it('keeps a problem in its place while it is read again', () => {
    expect(
      orderOf([
        aSource({ id: 'few' }),
        aSource({ id: 'down', failingSince, isRunning: true }),
      ]),
    ).toEqual(['down', 'few']);
  });
});
