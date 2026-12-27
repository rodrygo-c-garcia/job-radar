import { describe, expect, it, vi } from 'vitest';
import { SourceReadError } from '../application/ports/job-source.port.js';
import type { SourceCollection } from '../application/use-cases/collect-source.use-case.js';
import type { SourceRun } from '../domain/source-run.js';
import { CollectionLogger } from './collection-logger.js';

function collection(
  run: Partial<SourceRun> = {},
  cause?: unknown,
): SourceCollection {
  return {
    run: {
      sourceId: 'source:a',
      startedAt: new Date('2026-03-10T11:00:00.000Z'),
      finishedAt: new Date('2026-03-10T11:00:03.420Z'),
      status: 'ok',
      found: 19,
      added: 2,
      updated: 16,
      closed: 1,
      reopened: 1,
      error: null,
      isManual: false,
      ...run,
    },
    firstOk: false,
    incident: null,
    added: [],
    cause,
  };
}

function setup() {
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  return { logger, reporter: new CollectionLogger(logger) };
}

const calls = ({ log, warn, error }: ReturnType<typeof setup>['logger']) => ({
  log: log.mock.calls,
  warn: warn.mock.calls,
  error: error.mock.calls,
});

describe('CollectionLogger', () => {
  it('writes one line for a good run', () => {
    const { logger, reporter } = setup();
    reporter.collected(collection());
    expect(calls(logger)).toEqual({
      log: [['source:a ok: found 19, new 2, closed 1, in 3.4 s']],
      warn: [],
      error: [],
    });
  });

  it('warns about a sudden zero', () => {
    const { logger, reporter } = setup();
    reporter.collected(
      collection({ status: 'empty', found: 0, added: 0, closed: 0 }),
    );
    expect(calls(logger)).toEqual({
      log: [],
      warn: [['source:a empty: found 0, new 0, closed 0, in 3.4 s']],
      error: [],
    });
  });

  const failed = { status: 'failed', found: 0, added: 0, closed: 0 } as const;

  it('writes a source that could not be read in one line, without a stack', () => {
    const { logger, reporter } = setup();
    const error = new SourceReadError(
      'source:a',
      'odd shape:\n✖ bad\n  → at 0',
    );
    reporter.collected(collection({ ...failed, error: error.message }, error));
    expect(calls(logger)).toEqual({
      log: [],
      warn: [
        [
          'source:a failed: found 0, new 0, closed 0, in 3.4 s. Error: source:a: odd shape: ✖ bad → at 0',
        ],
      ],
      error: [],
    });
  });

  it('adds the stack of an unexpected error', () => {
    const { logger, reporter } = setup();
    const error = new TypeError('bad date');
    reporter.collected(collection({ ...failed, error: error.message }, error));
    expect(calls(logger)).toEqual({
      log: [],
      warn: [],
      error: [
        [
          'source:a failed: found 0, new 0, closed 0, in 3.4 s. Error: bad date',
          error.stack,
        ],
      ],
    });
  });

  it('writes a run history that is not available, with the stack', () => {
    const { logger, reporter } = setup();
    const error = new Error('connection lost');
    reporter.historyFailed('source:a', error);
    reporter.historyFailed('source:b', 'broken');
    expect(calls(logger)).toEqual({
      log: [],
      warn: [],
      error: [
        [
          'source:a: its run history could not be read or saved. Error: connection lost',
          error.stack,
        ],
        [
          'source:b: its run history could not be read or saved. Error: broken',
          undefined,
        ],
      ],
    });
  });

  it('warns about a skipped collection', () => {
    const { logger, reporter } = setup();
    reporter.skipped();
    expect(calls(logger)).toEqual({
      log: [],
      warn: [['Collection skipped: another one is still running']],
      error: [],
    });
  });

  it('writes one line for a read stopped with the app', () => {
    const { logger, reporter } = setup();
    reporter.stopped('source:a');
    expect(calls(logger)).toEqual({
      log: [['source:a stopped before its end. The next start reads it again']],
      warn: [],
      error: [],
    });
  });
});
