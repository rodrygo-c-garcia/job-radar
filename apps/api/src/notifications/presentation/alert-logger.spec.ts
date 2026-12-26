import { describe, expect, it, vi } from 'vitest';
import type { AlertedOpening } from '../domain/opening-alerts.js';
import { AlertLogger } from './alert-logger.js';

const opening = (id: number): AlertedOpening => ({
  id,
  title: 'DESARROLLADOR DE SOFTWARE',
  company: 'BANCO INVENTADO',
  city: 'COCHABAMBA',
  postedOn: '12/05/2026',
  closesOn: null,
  url: 'https://example.com/',
});

function setup() {
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  return { logger, reporter: new AlertLogger(logger) };
}

describe('AlertLogger', () => {
  it('writes one line for each message sent', () => {
    const { logger, reporter } = setup();
    reporter.accepted({ kind: 'summary', openings: [opening(7), opening(3)] });
    reporter.accepted({ kind: 'opening', openings: [opening(9)] });
    expect(logger.log.mock.calls).toEqual([
      ['Alert sent: summary of 2 openings (7, 3)'],
      ['Alert sent: opening 9'],
    ]);
  });

  it('writes which openings were in a rejected message', () => {
    const { logger, reporter } = setup();
    const summary = {
      kind: 'summary' as const,
      openings: [opening(7), opening(3)],
    };
    reporter.rejected(summary, 'HTTP 400: too\nlong');
    expect(logger.error.mock.calls).toEqual([
      [
        'Alert rejected and not sent again: summary of 2 openings (7, 3). HTTP 400: too long',
      ],
    ]);
  });

  it('warns when the alerts have to wait', () => {
    const { logger, reporter } = setup();
    reporter.failed('Telegram did not answer in time');
    expect(logger.warn.mock.calls).toEqual([
      [
        'The alerts wait and are tried again every minute. Telegram did not answer in time',
      ],
    ]);
  });
});
