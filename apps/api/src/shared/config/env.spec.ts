import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const database = {
  POSTGRES_USER: 'radar',
  POSTGRES_PASSWORD: 'a/b#c?d%41',
  POSTGRES_DB: 'radar_db',
};

describe('validateEnv', () => {
  it('stays on the local interface by default', () => {
    expect(validateEnv(database)).toEqual({
      ...database,
      COLLECTION_ENABLED: true,
      HOST: '127.0.0.1',
      PORT: 3000,
      POSTGRES_HOST: '127.0.0.1',
      POSTGRES_PORT: 5433,
    });
  });

  it('reads the ports as numbers', () => {
    const env = validateEnv({
      ...database,
      PORT: '8080',
      POSTGRES_PORT: '5432',
    });
    expect(env.PORT).toBe(8080);
    expect(env.POSTGRES_PORT).toBe(5432);
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('reads COLLECTION_ENABLED=%s', (value, expected) => {
    const env = validateEnv({ ...database, COLLECTION_ENABLED: value });
    expect(env.COLLECTION_ENABLED).toBe(expected);
  });

  it.each(['', 'False', 'flase', '0', 'no', ' false'])(
    'refuses COLLECTION_ENABLED="%s"',
    (value) => {
      expect(() =>
        validateEnv({ ...database, COLLECTION_ENABLED: value }),
      ).toThrow(/COLLECTION_ENABLED/);
    },
  );

  it.each(['POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_DB'])(
    'requires %s',
    (name) => {
      expect(() => validateEnv({ ...database, [name]: undefined })).toThrow(
        name,
      );
      expect(() => validateEnv({ ...database, [name]: '' })).toThrow(name);
    },
  );

  it('does not print the values when something is wrong', () => {
    const run = () => validateEnv({ ...database, POSTGRES_PORT: 'hunter2' });
    expect(run).toThrow(/POSTGRES_PORT/);
    expect(run).not.toThrow(/hunter2|a\/b#c/);
  });
});
