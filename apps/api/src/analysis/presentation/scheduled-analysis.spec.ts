import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScheduledAnalysis } from './scheduled-analysis.js';

describe('ScheduledAnalysis', () => {
  const analyzeOpenings = {
    execute: vi.fn(async () => {}),
    stop: vi.fn(async (_patienceMs: number) => {}),
  };
  const logError = vi.fn();

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(logError);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('analyzes what is pending at each check', async () => {
    const scheduled = new ScheduledAnalysis(analyzeOpenings);
    await scheduled.analyzePending();
    await scheduled.analyzePending();
    expect(analyzeOpenings.execute).toHaveBeenCalledTimes(2);
  });

  it('waits less than the grace of Compose on shutdown', async () => {
    await new ScheduledAnalysis(analyzeOpenings).onModuleDestroy();
    expect(analyzeOpenings.stop.mock.calls).toEqual([[15_000]]);
  });

  it('does nothing when the analysis is off', async () => {
    const scheduled = new ScheduledAnalysis(null);
    await scheduled.analyzePending();
    await scheduled.onModuleDestroy();
    expect(logError).not.toHaveBeenCalled();
  });

  it('logs an error of the database and goes on', async () => {
    const error = new Error('no database');
    analyzeOpenings.execute.mockRejectedValueOnce(error);
    const scheduled = new ScheduledAnalysis(analyzeOpenings);
    await expect(scheduled.analyzePending()).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith(
      'The analysis stopped until the next check: no database',
      error.stack,
    );
  });
});
