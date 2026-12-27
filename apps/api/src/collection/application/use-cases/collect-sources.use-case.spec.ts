import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlledSource } from '../../../../test/support/controlled-source.js';
import { defer } from '../../../../test/support/deferred.js';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import { InMemorySourceRuns } from '../../../../test/support/in-memory-source-runs.js';
import { InMemorySourceSettings } from '../../../../test/support/in-memory-source-settings.js';
import { CountOpenOpeningsUseCase } from '../../../openings/application/use-cases/count-open-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../../../openings/application/use-cases/register-openings.use-case.js';
import type { RunStatus, SourceRun } from '../../domain/source-run.js';
import type { CollectionReporter } from '../ports/collection-reporter.port.js';
import { ReadStoppedError, SourceReadError } from '../ports/job-source.port.js';
import { SourceReader } from '../source-reader.js';
import type { StoredRun } from '../ports/source-run-repository.port.js';
import {
  CollectSourceUseCase,
  type SourceCollection,
} from './collect-source.use-case.js';
import { CollectSourcesUseCase } from './collect-sources.use-case.js';

const MORNING = new Date('2026-03-10T07:00:00-04:00');
const BEFORE_ELEVEN = new Date('2026-03-10T10:59:59-04:00');
const ELEVEN = new Date('2026-03-10T11:00:00-04:00');
const FIVE_PAST_ELEVEN = new Date('2026-03-10T11:05:00-04:00');
const BEFORE_THREE = new Date('2026-03-10T14:55:00-04:00');
const THREE = new Date('2026-03-10T15:00:00-04:00');

/** Writes down what it is told, in order. */
class RecordingReporter implements CollectionReporter {
  readonly events: string[] = [];
  readonly collections: SourceCollection[] = [];
  readonly errors: unknown[] = [];

  collected(collection: SourceCollection): void {
    this.collections.push(collection);
    this.events.push(`${collection.run.sourceId} ${collection.run.status}`);
  }

  historyFailed(sourceId: string, error: unknown): void {
    this.errors.push(error);
    this.events.push(`${sourceId} history failed`);
  }

  stopped(sourceId: string): void {
    this.events.push(`${sourceId} stopped`);
  }

  skipped(): void {
    this.events.push('skipped');
  }
}

function runOf(
  sourceId: string,
  startedAt: Date,
  status: RunStatus = 'ok',
): SourceRun {
  return {
    sourceId,
    startedAt,
    finishedAt: startedAt,
    status,
    found: 0,
    added: 0,
    updated: 0,
    closed: 0,
    reopened: 0,
    error: status === 'failed' ? 'broken' : null,
    isManual: false,
  };
}

describe('CollectSourcesUseCase', () => {
  let now: Date;
  let runs: InMemorySourceRuns;
  let settings: InMemorySourceSettings;
  let reporter: RecordingReporter;
  let openings: InMemoryOpenings;
  let a: ControlledSource;
  let b: ControlledSource;
  let c: ControlledSource;
  let collectSources: CollectSourcesUseCase;

  beforeEach(() => {
    now = ELEVEN;
    runs = new InMemorySourceRuns();
    settings = new InMemorySourceSettings();
    reporter = new RecordingReporter();
    a = new ControlledSource('a');
    b = new ControlledSource('b');
    c = new ControlledSource('c');
    openings = new InMemoryOpenings();
    collectSources = create();
  });

  /** Another one on the same history is like a restart of the app. */
  function create() {
    return new CollectSourcesUseCase(
      [a, b, c],
      new SourceReader(
        new CollectSourceUseCase(
          new RegisterOpeningsUseCase(openings),
          new CountOpenOpeningsUseCase(openings),
          runs,
          settings,
          () => now,
        ),
        reporter,
        () => now,
      ),
      runs,
      settings,
      reporter,
      () => now,
    );
  }

  const reads = () => [a.reads, b.reads, c.reads];
  const finishAll = () => [a, b, c].forEach((source) => source.finish());

  it('reads one source after another, in order', async () => {
    const collecting = collectSources.execute();
    await a.started;
    expect(reads()).toEqual([1, 0, 0]);

    a.finish();
    await b.started;
    expect(reads()).toEqual([1, 1, 0]);
    expect(reporter.events).toEqual(['a ok']);

    b.finish();
    await c.started;
    c.finish();
    await collecting;
    expect(reads()).toEqual([1, 1, 1]);
    expect(reporter.events).toEqual(['a ok', 'b ok', 'c ok']);
    expect(reporter.collections.map(({ run }) => run)).toEqual(runs.saved);
  });

  it('goes on after a source that fails', async () => {
    const error = new SourceReadError('a', 'HTTP 503');
    const collecting = collectSources.execute();
    a.fail(error);
    b.fail(new TypeError('bad date'));
    c.finish();
    await collecting;

    expect(reporter.events).toEqual(['a failed', 'b failed', 'c ok']);
    expect(reporter.collections[0]?.cause).toBe(error);
  });

  it('goes on when the run of a source cannot be saved', async () => {
    const error = new Error('connection lost');
    const save = runs.save.bind(runs);
    runs.save = (run) =>
      run.sourceId === 'a' ? Promise.reject(error) : save(run);
    finishAll();
    await collectSources.execute();

    expect(reporter.events).toEqual(['a history failed', 'b ok', 'c ok']);
    expect(reporter.errors).toEqual([error]);
  });

  describe('which sources are due', () => {
    it('skips the ones that ran since the last scheduled time', async () => {
      runs.saved.push(runOf('a', BEFORE_ELEVEN), runOf('b', ELEVEN));
      finishAll();
      await collectSources.execute();

      expect(reads()).toEqual([1, 0, 1]);
      expect(reporter.events).toEqual(['a ok', 'c ok']);
    });

    it('does not repeat an ok or an empty run', async () => {
      runs.saved.push(
        runOf('a', MORNING, 'failed'),
        runOf('a', ELEVEN),
        runOf('b', ELEVEN, 'empty'),
      );
      finishAll();
      await collectSources.execute();
      expect(reads()).toEqual([0, 0, 1]);
    });

    it('says nothing when none is due', async () => {
      runs.saved.push(...['a', 'b', 'c'].map((id) => runOf(id, ELEVEN)));
      await collectSources.execute();
      expect(reads()).toEqual([0, 0, 0]);
      expect(reporter.events).toEqual([]);
    });
  });

  describe('with a source that is turned off', () => {
    const turn = (enabled: boolean) =>
      settings.save('b', { enabled, changedAt: now });

    it('skips it, and follows the schedule when it is on again', async () => {
      finishAll();
      await turn(false);
      await collectSources.execute();
      expect(reads()).toEqual([1, 0, 1]);
      expect(reporter.events).toEqual(['a ok', 'c ok']);

      await turn(true);
      now = FIVE_PAST_ELEVEN;
      await collectSources.execute();
      expect(reads()).toEqual([1, 1, 1]);
    });

    it('looks at it just before its turn, and lets a read end', async () => {
      const collecting = collectSources.execute();
      await a.started;
      await settings.save('a', { enabled: false, changedAt: now });
      await turn(false);
      finishAll();
      await collecting;
      expect(reporter.events).toEqual(['a ok', 'c ok']);
    });

    it('goes on with the rest when the settings cannot be read', async () => {
      const error = new Error('connection lost');
      vi.spyOn(settings, 'findAll').mockRejectedValueOnce(error);
      finishAll();
      await collectSources.execute();
      expect(reporter.events).toEqual(['a history failed', 'b ok', 'c ok']);
    });
  });

  describe('after a read by hand', () => {
    const byHand = (status: RunStatus) => ({
      ...runOf('a', ELEVEN, status),
      isManual: true,
    });

    it('does not repeat a good one at the same scheduled time', async () => {
      runs.saved.push(byHand('ok'));
      finishAll();
      await collectSources.execute();
      expect(reads()).toEqual([0, 1, 1]);
    });

    it.each<RunStatus>(['failed', 'empty'])(
      'still makes its visit and its three attempts after %s ones',
      async (status) => {
        runs.saved.push(byHand(status), byHand(status), byHand(status));
        const read = vi
          .spyOn(a, 'fetchOpenings')
          .mockRejectedValue(new SourceReadError('a', 'fetch failed'));
        finishAll();
        for (let check = 0; check < 5; check++) await collectSources.execute();
        expect(read).toHaveBeenCalledTimes(3);
      },
    );
  });

  describe('when it looks again and again', () => {
    beforeEach(finishAll);

    it('collects once after waking up late, and again at the next time', async () => {
      runs.saved.push(...['a', 'b', 'c'].map((id) => runOf(id, MORNING)));
      now = new Date('2026-03-10T13:20:00-04:00');
      await collectSources.execute();
      expect(reads()).toEqual([1, 1, 1]);

      now = new Date('2026-03-10T13:25:00-04:00');
      await collectSources.execute();
      now = BEFORE_THREE;
      await collectSources.execute();
      expect(reads()).toEqual([1, 1, 1]);
      expect(reporter.events).toEqual(['a ok', 'b ok', 'c ok']);

      now = THREE;
      await collectSources.execute();
      expect(reads()).toEqual([2, 2, 2]);
    });

    const noNetwork = new SourceReadError('a', 'fetch failed');

    it('tries a failed source again at the next check, until it is ok', async () => {
      const read = vi
        .spyOn(a, 'fetchOpenings')
        .mockRejectedValueOnce(noNetwork);
      await collectSources.execute();
      now = FIVE_PAST_ELEVEN;
      await collectSources.execute();
      now = BEFORE_THREE;
      await collectSources.execute();

      expect(read).toHaveBeenCalledTimes(2);
      expect(reporter.events).toEqual(['a failed', 'b ok', 'c ok', 'a ok']);
    });

    it('stops after three failures, until the next scheduled time', async () => {
      const read = vi.spyOn(a, 'fetchOpenings').mockRejectedValue(noNetwork);
      for (const minute of ['00', '05', '10', '15', '20']) {
        now = new Date(`2026-03-10T11:${minute}:00-04:00`);
        await collectSources.execute();
      }
      expect(read).toHaveBeenCalledTimes(3);
      expect(reporter.events).toEqual([
        'a failed',
        'b ok',
        'c ok',
        'a failed',
        'a failed',
      ]);

      now = THREE;
      await collectSources.execute();
      expect(read).toHaveBeenCalledTimes(4);
    });

    it('keeps the count of failures after a restart', async () => {
      const read = vi.spyOn(a, 'fetchOpenings').mockRejectedValue(noNetwork);
      await collectSources.execute();
      await collectSources.execute();

      const restarted = create();
      await restarted.execute();
      await restarted.execute();
      expect(read).toHaveBeenCalledTimes(3);
      expect(reads()).toEqual([0, 1, 1]);
    });

    describe('and the run of a source cannot be saved', () => {
      const diskFull = new Error('disk full');

      it('counts the visit as a failed attempt, up to three', async () => {
        const save = runs.save.bind(runs);
        runs.save = (run) =>
          run.sourceId === 'a' ? Promise.reject(diskFull) : save(run);
        for (const minute of ['00', '05', '10', '15', '20']) {
          now = new Date(`2026-03-10T11:${minute}:00-04:00`);
          await collectSources.execute();
        }
        expect(reads()).toEqual([3, 1, 1]);
        expect(reporter.events).toEqual([
          'a history failed',
          'b ok',
          'c ok',
          'a history failed',
          'a history failed',
        ]);

        now = THREE;
        await collectSources.execute();
        expect(reads()).toEqual([4, 2, 2]);
      });

      it('tries again at the next check, until it is saved', async () => {
        vi.spyOn(runs, 'save').mockRejectedValueOnce(diskFull);
        await collectSources.execute();
        now = FIVE_PAST_ELEVEN;
        await collectSources.execute();
        now = BEFORE_THREE;
        await collectSources.execute();
        expect(reads()).toEqual([2, 1, 1]);
        expect(reporter.events).toEqual([
          'a history failed',
          'b ok',
          'c ok',
          'a ok',
        ]);
      });

      // The unsaved visit is one of the three, wherever it falls.
      it.each([1, 2, 3])(
        'adds it to the saved failures, as attempt %i',
        async (unsaved) => {
          const read = vi
            .spyOn(a, 'fetchOpenings')
            .mockRejectedValue(noNetwork);
          const save = runs.save.bind(runs);
          runs.save = (run) =>
            run.sourceId === 'a' && read.mock.calls.length === unsaved
              ? Promise.reject(diskFull)
              : save(run);
          for (const minute of ['00', '05', '10', '15', '20']) {
            now = new Date(`2026-03-10T11:${minute}:00-04:00`);
            await collectSources.execute();
          }
          expect(read).toHaveBeenCalledTimes(3);
        },
      );
    });

    describe('and the clock goes back before the scheduled time', () => {
      it('does not repeat a saved visit', async () => {
        await collectSources.execute();
        now = BEFORE_ELEVEN;
        await collectSources.execute();
        now = ELEVEN;
        await collectSources.execute();
        expect(reads()).toEqual([1, 1, 1]);
      });

      it('still counts the visits that could not be saved', async () => {
        vi.spyOn(runs, 'save').mockRejectedValue(new Error('disk full'));
        await collectSources.execute();
        await collectSources.execute();
        await collectSources.execute();
        now = BEFORE_ELEVEN;
        await collectSources.execute();
        expect(reads()).toEqual([3, 3, 3]);
      });
    });

    // The first one decides whether the source is due. The second one is read
    // by CollectSourceUseCase, before it visits the site.
    it.each(['findRunsSince', 'findRunsSinceLastOk'] as const)(
      'tries again when %s could not read the history',
      async (method) => {
        const error = new Error('connection lost');
        // Only the first read of the history fails.
        vi.spyOn(runs, method).mockRejectedValueOnce(error);
        await collectSources.execute();
        expect(reads()).toEqual([0, 1, 1]);
        expect(reporter.events).toEqual(['a history failed', 'b ok', 'c ok']);
        expect(reporter.errors).toEqual([error]);

        now = FIVE_PAST_ELEVEN;
        await collectSources.execute();
        expect(reads()).toEqual([1, 1, 1]);
        expect(reporter.events.slice(3)).toEqual(['a ok']);
      },
    );
  });

  describe('when another collection is running', () => {
    it('skips the second one and says it', async () => {
      const first = collectSources.execute();
      await a.started;
      await collectSources.execute();
      expect(reads()).toEqual([1, 0, 0]);
      expect(reporter.events).toEqual(['skipped']);

      finishAll();
      await first;
      expect(reads()).toEqual([1, 1, 1]);
    });

    it('collects again once the first one ends', async () => {
      finishAll();
      await collectSources.execute();
      now = THREE;
      await collectSources.execute();
      expect(reads()).toEqual([2, 2, 2]);
      expect(reporter.events).not.toContain('skipped');
    });
  });

  it('says whether it is running', async () => {
    expect(collectSources.isRunning).toBe(false);
    const collecting = collectSources.execute();
    expect(collectSources.isRunning).toBe(true);
    await a.started;
    finishAll();
    await c.started;
    expect(collectSources.isRunning).toBe(true);
    await collecting;
    expect(collectSources.isRunning).toBe(false);
  });

  describe('stop', () => {
    it('waits for the current source and skips the rest', async () => {
      const collecting = collectSources.execute();
      await a.started;
      let stopped = false;
      const stopping = collectSources.stop().then(() => {
        stopped = true;
      });
      // Enough turns for a stop that does not wait to end.
      await new Promise(setImmediate);
      expect(stopped).toBe(false);

      finishAll();
      await stopping;
      expect(runs.saved.map(({ sourceId }) => sourceId)).toEqual(['a']);
      await collecting;
      expect(reads()).toEqual([1, 0, 0]);
      expect(reporter.events).toEqual(['a ok']);
    });

    it('tells the current source, which can end without a run', async () => {
      const read = vi.spyOn(a, 'fetchOpenings').mockImplementation(
        (signal?: AbortSignal) =>
          new Promise<[]>((_resolve, reject) => {
            signal?.addEventListener('abort', () =>
              reject(new ReadStoppedError('a')),
            );
          }),
      );
      const collecting = collectSources.execute();
      await vi.waitFor(() => expect(read).toHaveBeenCalled());

      await collectSources.stop();
      await collecting;
      expect(runs.saved).toEqual([]);
      expect(reporter.events).toEqual(['a stopped']);
      expect(reads()).toEqual([0, 0, 0]);

      // It is still due, so the next start reads it again.
      read.mockRestore();
      finishAll();
      await create().execute();
      expect(reporter.events).toEqual(['a stopped', 'a ok', 'b ok', 'c ok']);
    });

    it('does not start a source while it checks whether it is due', async () => {
      const history = defer<StoredRun[]>();
      runs.findRunsSince = () => history.promise;
      const collecting = collectSources.execute();
      const stopping = collectSources.stop();
      history.resolve([]);

      await Promise.all([collecting, stopping]);
      expect(reads()).toEqual([0, 0, 0]);
    });

    it('ends at once when nothing runs, and nothing starts later', async () => {
      await collectSources.stop();
      await collectSources.execute();
      expect(reads()).toEqual([0, 0, 0]);
      expect(reporter.events).toEqual([]);
    });
  });
});
