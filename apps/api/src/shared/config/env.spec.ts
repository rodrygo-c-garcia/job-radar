import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE_DIR, validateEnv } from './env.js';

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
      DISPLAY_NAME: '',
      GEMINI_API_KEY: '',
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
      HOST: '127.0.0.1',
      PORT: 3000,
      PROFILE_DIR: DEFAULT_PROFILE_DIR,
      POSTGRES_HOST: '127.0.0.1',
      POSTGRES_PORT: 5433,
      TELEGRAM_BOT_TOKEN: '',
      TELEGRAM_CHAT_ID: '',
    });
  });

  it('looks for the profile in the config folder of the repository', () => {
    expect(existsSync(join(DEFAULT_PROFILE_DIR, 'cv.example.json'))).toBe(true);
  });

  it.each([
    ['/app/config', '/app/config'],
    ['', DEFAULT_PROFILE_DIR],
    [' ', DEFAULT_PROFILE_DIR],
  ])('reads PROFILE_DIR="%s"', (value, expected) => {
    const env = validateEnv({ ...database, PROFILE_DIR: value });
    expect(env.PROFILE_DIR).toBe(expected);
  });

  it('refuses a PROFILE_DIR that depends on where the app starts', () => {
    expect(() => validateEnv({ ...database, PROFILE_DIR: './config' })).toThrow(
      /PROFILE_DIR/,
    );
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

  it('reads both settings of Telegram', () => {
    const telegram = {
      TELEGRAM_BOT_TOKEN: '123456:invented-token',
      TELEGRAM_CHAT_ID: '-1001',
    };
    expect(validateEnv({ ...database, ...telegram })).toMatchObject(telegram);
  });

  it.each(['', '  '])('takes "%s" as Telegram not set', (value) => {
    const env = validateEnv({
      ...database,
      TELEGRAM_BOT_TOKEN: value,
      TELEGRAM_CHAT_ID: value,
    });
    expect(env).toMatchObject({ TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '' });
  });

  it.each([
    ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'],
    ['TELEGRAM_CHAT_ID', 'TELEGRAM_BOT_TOKEN'],
  ])('refuses %s without %s, and does not print it', (given, missing) => {
    for (const empty of [undefined, '', ' ']) {
      const run = () =>
        validateEnv({ ...database, [given]: 'hunter2', [missing]: empty });
      expect(run).toThrow(
        'Set both TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID, or neither',
      );
      expect(run).toThrow(`at ${missing}`);
      expect(run).not.toThrow(/hunter2/);
    }
  });

  it('reads the settings of Gemini', () => {
    const gemini = {
      GEMINI_API_KEY: 'invented-key',
      GEMINI_MODEL: 'some-other-model',
    };
    expect(validateEnv({ ...database, ...gemini })).toMatchObject(gemini);
  });

  it.each(['', '  '])('takes "%s" as Gemini not set', (value) => {
    const env = validateEnv({
      ...database,
      GEMINI_API_KEY: value,
      GEMINI_MODEL: value,
    });
    expect(env).toMatchObject({
      GEMINI_API_KEY: '',
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
    });
  });

  it.each([
    ['Ana', 'Ana'],
    ['  Ana María ', 'Ana María'],
    ['   ', ''],
    ['a'.repeat(40), 'a'.repeat(40)],
    [` ${'a'.repeat(40)} `, 'a'.repeat(40)],
  ])('reads DISPLAY_NAME="%s"', (value, expected) => {
    const env = validateEnv({ ...database, DISPLAY_NAME: value });
    expect(env.DISPLAY_NAME).toBe(expected);
  });

  it('refuses a DISPLAY_NAME of more than 40 characters, unprinted', () => {
    const run = () =>
      validateEnv({ ...database, DISPLAY_NAME: 'Ana'.repeat(14) });
    expect(run).toThrow(/DISPLAY_NAME/);
    expect(run).not.toThrow(/AnaAna/);
  });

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
