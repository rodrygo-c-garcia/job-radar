import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defer } from '../../../test/support/deferred.js';
import type { RescoredAnalyses } from '../application/ports/analysis-repository.port.js';
import { ScoreUpdate } from './score-update.js';

describe('ScoreUpdate', () => {
  const log = vi.fn();
  const error = vi.fn();

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(log);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(error);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('works in the background, and closing waits for it', async () => {
    const result = defer<RescoredAnalyses>();
    const update = new ScoreUpdate({ execute: () => result.promise });
    expect(update.onApplicationBootstrap()).toBeUndefined();
    expect(log).not.toHaveBeenCalled();

    const closed = vi.fn();
    const closing = update.onModuleDestroy().then(closed);
    await Promise.resolve();
    expect(closed).not.toHaveBeenCalled();

    result.resolve({ rescored: 5, changed: 2 });
    await closing;
    expect(log.mock.calls).toEqual([
      ['The rules of the score changed: 5 analyses computed again, 2 changed'],
    ]);
  });

  it('says nothing when every score has the current rules', async () => {
    const update = new ScoreUpdate({
      execute: () => Promise.resolve({ rescored: 0, changed: 0 }),
    });
    update.onApplicationBootstrap();
    await update.onModuleDestroy();
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('logs a failure and lets the app go on', async () => {
    const update = new ScoreUpdate({
      execute: () => Promise.reject(new Error('no database')),
    });
    update.onApplicationBootstrap();
    await update.onModuleDestroy();
    expect(error.mock.calls).toEqual([
      [
        'The stored scores were not computed again: no database',
        expect.any(String),
      ],
    ]);
  });
});
