import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlledSource } from '../../../../test/support/controlled-source.js';
import { InMemoryOpenings } from '../../../../test/support/in-memory-openings.js';
import { InMemorySourceRuns } from '../../../../test/support/in-memory-source-runs.js';
import { InMemorySourceSettings } from '../../../../test/support/in-memory-source-settings.js';
import { CountOpenOpeningsUseCase } from '../../../openings/application/use-cases/count-open-openings.use-case.js';
import { RegisterOpeningsUseCase } from '../../../openings/application/use-cases/register-openings.use-case.js';
import type { RunStatus } from '../../domain/source-run.js';
import { SourceReader } from '../source-reader.js';
import { CollectSourceUseCase } from './collect-source.use-case.js';
import { ListSourcesUseCase } from './list-sources.use-case.js';

const at = (time: string) => new Date(`2026-03-10T${time}:00-04:00`);

describe('ListSourcesUseCase', () => {
  let now: Date;
  let runs: InMemorySourceRuns;
  let settings: InMemorySourceSettings;
  let a: ControlledSource;
  let b: ControlledSource;
  let reader: SourceReader;

  beforeEach(() => {
    now = at('12:00');
    runs = new InMemorySourceRuns();
    settings = new InMemorySourceSettings();
    a = new ControlledSource('a');
    b = new ControlledSource('b', 'BO');
    const openings = new InMemoryOpenings();
    reader = new SourceReader(
      new CollectSourceUseCase(
        new RegisterOpeningsUseCase(openings),
        new CountOpenOpeningsUseCase(openings),
        runs,
        settings,
        () => now,
      ),
      {
        collected: vi.fn(),
        historyFailed: vi.fn(),
        stopped: vi.fn(),
        skipped: vi.fn(),
      },
      () => now,
    );
  });

  function save(time: string, status: RunStatus, isManual = false) {
    return runs.save({
      sourceId: 'a',
      startedAt: at(time),
      finishedAt: at(time),
      status,
      found: 3,
      added: 2,
      updated: 0,
      closed: 1,
      reopened: 0,
      error: null,
      isManual,
    });
  }

  const list = (isCollectionOn = true) =>
    new ListSourcesUseCase(
      [b, a],
      reader,
      runs,
      settings,
      isCollectionOn,
      () => now,
    ).execute();

  async function ofA(isCollectionOn?: boolean) {
    const found = (await list(isCollectionOn)).find(({ id }) => id === 'a');
    if (!found) throw new Error('Not in the list');
    return found;
  }

  it('has every source in the order it is read, also without runs', async () => {
    await save('11:00', 'ok');
    expect(await list()).toEqual([
      {
        id: 'b',
        name: 'b.example.com',
        country: 'BO',
        enabled: true,
        lastRun: null,
        failingSince: null,
        isRunning: false,
        nextRunAt: now,
      },
      {
        id: 'a',
        name: 'a.example.com',
        country: null,
        enabled: true,
        lastRun: expect.objectContaining({
          status: 'ok',
          startedAt: at('11:00'),
          found: 3,
          added: 2,
          closed: 1,
        }) as unknown,
        failingSince: null,
        isRunning: false,
        nextRunAt: at('15:00'),
      },
    ]);
  });

  it('shows the last read, also one by hand that went wrong', async () => {
    await save('11:00', 'ok');
    await save('11:30', 'empty', true);
    expect(await ofA()).toMatchObject({
      lastRun: { status: 'empty', startedAt: at('11:30') },
      failingSince: null,
      nextRunAt: at('15:00'),
    });
  });

  it('is failing only when it is down, since its first bad read', async () => {
    await save('07:00', 'ok');
    await save('11:00', 'failed');
    await save('11:05', 'failed');
    expect(await ofA()).toMatchObject({ failingSince: null, nextRunAt: now });
    await save('11:10', 'failed');
    expect(await ofA()).toMatchObject({
      failingSince: at('11:00'),
      // Its three attempts are spent.
      nextRunAt: at('15:00'),
    });
  });

  it('has no next read nor incident while it is off', async () => {
    await save('07:00', 'empty');
    await settings.save('a', { enabled: false, changedAt: at('11:30') });
    expect(await ofA()).toMatchObject({
      enabled: false,
      lastRun: { status: 'empty' },
      failingSince: null,
      nextRunAt: null,
    });

    await settings.save('a', { enabled: true, changedAt: now });
    expect(await ofA()).toMatchObject({
      enabled: true,
      failingSince: null,
      nextRunAt: now,
    });
  });

  it('has no next read with the collection off', async () => {
    expect((await ofA(false)).nextRunAt).toBeNull();
  });

  it('says which one is being read, and when comes the one after', async () => {
    const reading = reader.hold(() => reader.read(a, { isManual: false }));
    const [other, one] = await list();
    expect(other).toMatchObject({ isRunning: false, nextRunAt: now });
    expect(one).toMatchObject({ isRunning: true, nextRunAt: at('15:00') });
    a.finish();
    await reading;
    expect(await ofA()).toMatchObject({ isRunning: false });
  });

  it('is still due while it is read by hand', async () => {
    const reading = reader.hold(() => reader.read(a, { isManual: true }));
    expect(await ofA()).toMatchObject({ isRunning: true, nextRunAt: now });
    await save('11:00', 'ok');
    expect(await ofA()).toMatchObject({
      isRunning: true,
      nextRunAt: at('15:00'),
    });
    a.finish();
    await reading;
  });

  it('counts the attempts that could not be saved', async () => {
    vi.spyOn(runs, 'save').mockRejectedValue(new Error('disk full'));
    a.finish();
    for (let attempt = 0; attempt < 3; attempt++) {
      expect((await ofA()).nextRunAt).toEqual(now);
      await reader.hold(() => reader.read(a, { isManual: false }));
    }
    expect((await ofA()).nextRunAt).toEqual(at('15:00'));
  });
});
