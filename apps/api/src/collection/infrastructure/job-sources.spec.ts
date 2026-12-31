import { describe, expect, it } from 'vitest';
import { createJobSources } from './job-sources.js';

describe('createJobSources', () => {
  it('has each company of evaluar.com, the software companies, the boards of other countries and then Trabajito', () => {
    // Creating a source does not read it.
    const sources = createJobSources({
      storedOpenings: { execute: () => Promise.resolve([]) },
      discardedTitles: { save: () => Promise.resolve() },
      logger: { warn: () => undefined },
      now: () => new Date(),
    });
    expect(sources.map(({ id }) => id)).toEqual([
      'evaluar:bancoganadero',
      'evaluar:bancoeconomico',
      'evaluar:nexocorp',
      'evaluar:bancounion',
      'evaluar:bnb',
      'evaluar:embol',
      'evaluar:grupokantutani',
      'evaluar:bcpbolivia',
      'evaluar:ypfbrefinacion',
      'evaluar:bagobolivia',
      'evaluar:proesa',
      'evaluar:postulate',
      'evaluar:bancosol',
      'evaluar:bancobisa',
      'evaluar:bancofie',
      'evaluar:tiendas3b',
      'evaluar:sofia',
      'evaluar:unifranz',
      'assuresoft',
      'workable:jalasoft',
      'freshteam:tugerente',
      'datec',
      'contably',
      'greenhouse:duckworksmillworksolutions',
      'greenhouse:encora10',
      'recruitee:joinready',
      'recruitee:easyapplyrekluti',
      'salamanca',
      'indatta',
      'getonbrd',
      'himalayas',
      'trabajito',
    ]);
    // For the cards of the panel.
    expect(new Set(sources.map(({ country }) => country))).toEqual(
      new Set(['BO', null]),
    );
  });
});

describe('the unit tests', () => {
  it('cannot use the network', async () => {
    // A local address where nothing listens, in case the block is broken.
    await expect(fetch('http://127.0.0.1:1')).rejects.toThrow(
      'The tests never use the network',
    );
  });
});
