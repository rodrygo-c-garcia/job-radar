import { describe, expect, it } from 'vitest';
import { isOwnHost } from './host-check.js';

describe('isOwnHost', () => {
  it.each([
    'localhost',
    'localhost:3000',
    'LOCALHOST:4200',
    '127.0.0.1',
    '127.0.0.1:3000',
    '[::1]',
    '[::1]:3000',
    'api',
    'api:3000',
  ])('accepts "%s"', (host) => {
    expect(isOwnHost(host)).toBe(true);
  });

  it.each([
    undefined,
    '',
    ' ',
    'evil.example.com',
    'evil.example.com:3000',
    // Names of others that have one of ours inside.
    'localhost.example.com',
    '127.0.0.1.example.com:3000',
    'api.example.com',
    'my-api',
    'notlocalhost',
    'localhost@example.com',
    'example.com#localhost',
    'localhost\nexample.com',
    'localhost, example.com',
    // Other addresses, or our names written in another way.
    '0.0.0.0:3000',
    '127.0.0.2',
    '192.168.0.10:3000',
    '127x0x0x1',
    '::1',
    '[::1',
    '[::2]:3000',
    'localhost.',
    'localhost:',
    'localhost:abc',
    'localhost:3000:3000',
    'db:5432',
  ])('refuses "%s"', (host) => {
    expect(isOwnHost(host)).toBe(false);
  });
});
