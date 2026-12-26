import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlledSource } from '../../../../test/support/controlled-source.js';
import { defer } from '../../../../test/support/deferred.js';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import { InMemorySourceRuns } from '../../../../test/support/in-memory-source-runs.js';
import { InMemorySourceSettings } from '../../../../test/support/in-memory-source-settings.js';
import { CountOpenOpeningsUseCase } from '../../../openings/application/use-cases/count-open-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../../../openings/application/use-cases/register-openings.use-case.js';
import { SourceReadError } from '../ports/job-source.port.js';
import { SourceReader } from '../source-reader.js';
import { CollectSourceUseCase } from './collect-source.use-case.js';
import { CollectSourcesUseCase } from './collect-sources.use-case.js';
import { ReadSourceNowUseCase } from './read-source-now.use-case.js';

const ELEVEN = new Date('2026-03-10T11:00:00-04:00');
const MINUTE_MS = 60_000;

describe('ReadSourceNowUseCase', () => {
  let now: Date;
  let runs: InMemorySourceRuns;
  let settings: InMemorySourceSettings;
  let a: ControlledSource;
  let b: ControlledSource;
  let reader: SourceReader;
  let schedule: CollectSourcesUseCase;
  let readNow: ReadSourceNowUseCase;
  const reporter = {
    collected: vi.fn(),
    historyFailed: vi.fn(),
    stopped: vi.fn(),
    skipped: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    now = ELEVEN;
    runs = new InMemorySourceRuns();
    settings = new InMemorySourceSettings();
    a = new ControlledSource('a');
    b = new ControlledSource('b');
    const openings = new InMemoryOpenings();
    const clock = () => now;
    reader = new SourceReader(
      new CollectSourceUseCase(
        new RegisterOpeningsUseCase(openings),
        new CountOpenOpeningsUseCase(openings),
        runs,
        settings,
        clock,
      ),
      reporter,
      clock,
    );
    schedule = new CollectSourcesUseCase(
      [a, b],
      reader,
      runs,
      settings,
      reporter,
      clock,
    );
    readNow = create();
  });

  function create(isCollectionOn = true) {
    return new ReadSourceNowUseCase(
      [a, b],
      reader,
      runs,
      settings,
      isCollectionOn,
      () => now,
    );
  }

  const wait = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };
  const ended = () => vi.waitFor(() => expect(reader.isRunning).toBe(false));

  it('starts to read only that source, without waiting for its end', async () => {
    expect(await readNow.execute('b')).toEqual({ status: 'started' });
    expect(reader.readingId).toBe('b');
    expect(schedule.isRunning).toBe(true);
    await b.started;
    expect(runs.saved).toEqual([]);

    b.finish();
    await ended();
    expect(runs.saved).toMatchObject([
      { sourceId: 'b', status: 'ok', isManual: true },
    ]);
    expect(reader.readingId).toBeNull();
    expect(a.reads).toBe(0);
    expect(reporter.collected).toHaveBeenCalledTimes(1);
  });

  it('starts one read when two are asked at once', async () => {
    const answers = await Promise.all([
      readNow.execute('a'),
      readNow.execute('a'),
      readNow.execute('b'),
    ]);
    expect(answers).toEqual([
      { status: 'started' },
      { status: 'running' },
      { status: 'running' },
    ]);
    a.finish();
    await ended();
    expect([a.reads, b.reads]).toEqual([1, 0]);
  });

  it('shares one lock with the schedule, both ways', async () => {
    const collecting = schedule.execute();
    await a.started;
    expect(await readNow.execute('b')).toEqual({ status: 'running' });
    a.finish();
    b.finish();
    await collecting;
    expect(b.reads).toBe(1);

    wait(15 * MINUTE_MS);
    await readNow.execute('a');
    await schedule.execute();
    expect(reporter.skipped).toHaveBeenCalledTimes(1);
    await ended();
  });

  it('refuses in order: unknown, running, off, and read just now', async () => {
    a.finish();
    b.finish();
    await schedule.execute();
    expect(await readNow.execute('c')).toEqual({ status: 'unknown' });
    expect(await create(false).execute('c')).toEqual({ status: 'unknown' });
    expect(await create(false).execute('a')).toEqual({
      status: 'collection-off',
    });
    await settings.save('a', { enabled: false, changedAt: now });
    expect(await readNow.execute('a')).toEqual({ status: 'disabled' });
    expect(await readNow.execute('b')).toMatchObject({ status: 'too-soon' });

    let release!: () => void;
    const busy = reader.hold(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    expect(await readNow.execute('c')).toEqual({ status: 'unknown' });
    expect(await readNow.execute('a')).toEqual({ status: 'running' });
    release();
    await busy;
    expect([a.reads, b.reads]).toEqual([1, 1]);
  });

  it.each(['ok', 'failed', 'empty'] as const)(
    'waits 15 minutes since the end of the last read, also a(n) %s one',
    async (status) => {
      await runs.save({
        sourceId: 'a',
        startedAt: new Date(now.getTime() - 5 * MINUTE_MS),
        finishedAt: now,
        status,
        found: 0,
        added: 0,
        updated: 0,
        closed: 0,
        reopened: 0,
        error: null,
        isManual: false,
      });
      expect(await readNow.execute('a')).toEqual({
        status: 'too-soon',
        retryAfterMs: 15 * MINUTE_MS,
      });
      wait(15 * MINUTE_MS - 1);
      expect(await readNow.execute('a')).toEqual({
        status: 'too-soon',
        retryAfterMs: 1,
      });
      expect(a.reads).toBe(0);
      // A refusal frees the lock.
      expect(reader.isRunning).toBe(false);

      wait(1);
      expect(await readNow.execute('a')).toEqual({ status: 'started' });
      a.finish();
      await ended();
      expect(a.reads).toBe(1);
    },
  );

  it('saves a failure as a run', async () => {
    a.fail(new SourceReadError('a', 'HTTP 503'));
    expect(await readNow.execute('a')).toEqual({ status: 'started' });
    await ended();
    expect(runs.saved).toMatchObject([{ status: 'failed', isManual: true }]);
  });

  describe('when its run cannot be saved', () => {
    beforeEach(() => {
      vi.spyOn(runs, 'save').mockRejectedValue(new Error('disk full'));
      a.finish();
      b.finish();
    });

    it('says it, waits the same, and spends no attempt of the schedule', async () => {
      await readNow.execute('a');
      await ended();
      expect(reporter.historyFailed).toHaveBeenCalledTimes(1);
      expect(await readNow.execute('a')).toMatchObject({ status: 'too-soon' });

      for (let check = 0; check < 5; check++) await schedule.execute();
      expect(a.reads).toBe(1 + 3);
    });
  });

  it('rejects and frees the lock when the history cannot be read', async () => {
    const error = new Error('connection lost');
    vi.spyOn(settings, 'findAll').mockRejectedValueOnce(error);
    await expect(readNow.execute('a')).rejects.toBe(error);
    expect(reader.isRunning).toBe(false);
    expect(a.reads).toBe(0);
  });

  it('makes the stop of the app wait for it, and starts none later', async () => {
    await readNow.execute('a');
    await a.started;
    let stopped = false;
    const stopping = schedule.stop().then(() => {
      stopped = true;
    });
    await new Promise(setImmediate);
    expect(stopped).toBe(false);
    a.finish();
    await stopping;
    expect(runs.saved).toHaveLength(1);
    expect(await readNow.execute('b')).toEqual({ status: 'running' });
    expect(b.reads).toBe(0);
  });

  it('lets the app stop cleanly when the checks fail meanwhile', async () => {
    const error = new Error('connection lost');
    const answer = defer<never>();
    vi.spyOn(settings, 'findAll').mockReturnValueOnce(answer.promise);
    const refused = expect(readNow.execute('a')).rejects.toBe(error);
    let stopped = false;
    const stopping = schedule.stop().then(() => {
      stopped = true;
    });
    await new Promise(setImmediate);
    expect(stopped).toBe(false);

    answer.reject(error);
    await expect(stopping).resolves.toBeUndefined();
    await refused;
    expect(reader.isRunning).toBe(false);
    expect(a.reads).toBe(0);
  });

  it('does not start when the app stops during the checks', async () => {
    const asked = readNow.execute('a');
    await schedule.stop();
    expect(await asked).toEqual({ status: 'running' });
    expect(a.reads).toBe(0);
  });
});
