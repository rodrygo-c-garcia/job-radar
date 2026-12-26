import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlledSource } from '../../../test/support/controlled-source.js';
import { InMemoryOpenings } from '../../../test/support/in-memory-openings.js';
import { InMemorySourceRuns } from '../../../test/support/in-memory-source-runs.js';
import { InMemorySourceSettings } from '../../../test/support/in-memory-source-settings.js';
import { CountOpenOpeningsUseCase } from '../../openings/application/use-cases/count-open-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../../openings/application/use-cases/register-openings.use-case.js';
import type { Env } from '../../shared/config/env.js';
import { SourceReader } from '../application/source-reader.js';
import { CollectSourceUseCase } from '../application/use-cases/collect-source.use-case.js';
import { CollectSourcesUseCase } from '../application/use-cases/collect-sources.use-case.js';
import { ScheduledCollection } from './scheduled-collection.js';

const NOW = new Date('2026-03-10T11:30:00-04:00');

describe('ScheduledCollection', () => {
  let source: ControlledSource;
  let runs: InMemorySourceRuns;
  const reporter = {
    collected: vi.fn(),
    historyFailed: vi.fn(),
    stopped: vi.fn(),
    skipped: vi.fn(),
  };

  beforeEach(() => {
    source = new ControlledSource('source:a');
    runs = new InMemorySourceRuns();
    vi.spyOn(Logger.prototype, 'log').mockReturnValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  function create(enabled = true) {
    const openings = new InMemoryOpenings();
    const settings = new InMemorySourceSettings();
    const collectSource = new CollectSourceUseCase(
      new RegisterOpeningsUseCase(openings),
      new CountOpenOpeningsUseCase(openings),
      runs,
      settings,
      () => NOW,
    );
    return new ScheduledCollection(
      new CollectSourcesUseCase(
        [source],
        new SourceReader(collectSource, reporter, () => NOW),
        runs,
        settings,
        reporter,
        () => NOW,
      ),
      new ConfigService<Env, true>({ COLLECTION_ENABLED: enabled }),
    );
  }

  it('collects the due sources on start, without waiting for them', async () => {
    const scheduled = create();
    // It returns nothing, so Nest does not wait for the source.
    expect(scheduled.onApplicationBootstrap()).toBeUndefined();
    await source.started;
    source.finish();
    await scheduled.onModuleDestroy();
    expect(runs.saved).toHaveLength(1);

    const restarted = create();
    restarted.onApplicationBootstrap();
    await restarted.onModuleDestroy();
    expect(source.reads).toBe(1);
  });

  it('collects only the due sources at each check', async () => {
    const scheduled = create();
    source.finish();
    await scheduled.collectDue();
    await scheduled.collectDue();
    expect(source.reads).toBe(1);
  });

  it('does nothing with the setting off', async () => {
    const scheduled = create(false);
    scheduled.onApplicationBootstrap();
    await scheduled.collectDue();
    await scheduled.onModuleDestroy();
    expect(source.reads).toBe(0);
    expect(reporter.historyFailed).not.toHaveBeenCalled();
  });

  it('logs an error that nobody expected and goes on', async () => {
    const error = new Error('broken reporter');
    const logged = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
    reporter.collected.mockImplementation(() => {
      throw error;
    });
    reporter.historyFailed.mockImplementation(() => {
      throw error;
    });
    const scheduled = create();
    source.finish();

    await expect(scheduled.collectDue()).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith(
      'The collection stopped: broken reporter',
      error.stack,
    );
  });
});
