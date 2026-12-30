import { describe, expect, it } from 'vitest';
import { hostOf, siteName } from './site';

describe('the site of a posting', () => {
  it.each([
    ['https://www.getonbrd.com/jobs/1', 'getonbrd.com', 'Get on Board'],
    ['https://uno.example/1', 'uno.example', 'uno.example'],
    ['not an address', '', ''],
  ])('%s is of "%s"', (url, host, name) => {
    expect(hostOf(url)).toBe(host);
    expect(siteName(url)).toBe(name);
  });
});
