import { describe, expect, it } from 'vitest';
import { createJobSources } from './job-sources.js';

describe('createJobSources', () => {
  it('has one source for each company of evaluar.com', () => {
    // Creating a source does not read it.
    expect(createJobSources().map(({ id }) => id)).toEqual([
      'evaluar:bancoganadero',
      'evaluar:bancoeconomico',
      'evaluar:nexocorp',
      'evaluar:bancounion',
      'evaluar:bnb',
      'evaluar:embol',
      'evaluar:grupokantutani',
    ]);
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
