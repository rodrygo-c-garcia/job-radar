import { describe, expect, it, vi } from 'vitest';
import type { AlertedOpening } from '../domain/opening-alerts.js';
import { AlertLogger } from './alert-logger.js';

const opening = (id: number): AlertedOpening => ({
  id,
  title: 'DESARROLLADOR DE SOFTWARE',
  company: 'BANCO INVENTADO',
  city: 'COCHABAMBA',
  posted: null,
  closes: null,
  topic: 'development',
  url: 'https://example.com/',
  twins: [],
  match: null,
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

  it('writes the openings of the same job together', () => {
    const { logger, reporter } = setup();
    const job = { ...opening(7), twins: [{ id: 9, url: 'https://b.com/' }] };
    reporter.accepted({ kind: 'summary', openings: [job, opening(3)] });
    reporter.accepted({ kind: 'opening', openings: [job] });
    expect(logger.log.mock.calls).toEqual([
      ['Alert sent: summary of 2 openings (7+9, 3)'],
      ['Alert sent: opening 7+9'],
    ]);
  });

  it('writes what did not fit in the messages of a summary', () => {
    const { logger, reporter } = setup();
    reporter.leftOut([7, 9]);
    expect(logger.warn.mock.calls).toEqual([
      ['Not told, and only in the panel: 2 openings did not fit (7, 9)'],
    ]);
  });

  it('writes which opening needed no message, and why', () => {
    const { logger, reporter } = setup();
    reporter.repeated(9, 7);
    expect(logger.log.mock.calls).toEqual([
      ['Alert not needed: opening 9 is the same job as 7, already notified'],
    ]);
  });

  it('writes the ids of the sources that broke or recovered', () => {
    const { logger, reporter } = setup();
    const source = { incidentId: 1, name: 'site.example.com' };
    reporter.accepted({
      kind: 'source-down',
      sources: ['test:a', 'test:b'].map((sourceId) => ({
        ...source,
        sourceId,
        since: '10/03/2026 07:00',
        problem: 'failed' as const,
      })),
    });
    reporter.accepted({
      kind: 'source-recovered',
      sources: [{ ...source, sourceId: 'test:a', hasOpenings: true }],
    });
    expect(logger.log.mock.calls).toEqual([
      ['Alert sent: sources down (test:a, test:b)'],
      ['Alert sent: sources recovered (test:a)'],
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
