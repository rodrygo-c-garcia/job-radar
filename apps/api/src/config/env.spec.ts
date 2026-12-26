import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const DATABASE_URL = 'postgres://user:pass@127.0.0.1:5433/job_radar';

describe('validateEnv', () => {
  it('stays on the local interface by default', () => {
    expect(validateEnv({ DATABASE_URL })).toEqual({
      HOST: '127.0.0.1',
      PORT: 3000,
      DATABASE_URL,
    });
  });

  it('reads the port as a number', () => {
    expect(validateEnv({ DATABASE_URL, PORT: '8080' }).PORT).toBe(8080);
  });

  it('names the missing variable', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects another database without printing the value', () => {
    const run = () =>
      validateEnv({ DATABASE_URL: 'mysql://user:hunter2@db/x' });
    expect(run).toThrow(/DATABASE_URL/);
    expect(run).not.toThrow(/hunter2/);
  });
});
