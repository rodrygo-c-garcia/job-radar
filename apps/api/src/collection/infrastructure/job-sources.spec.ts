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
