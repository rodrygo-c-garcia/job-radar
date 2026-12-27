import { beforeEach, describe, expect, it } from 'vitest';
import { ControlledSource } from '../../../../test/support/controlled-source.js';
import { InMemorySourceRuns } from '../../../../test/support/in-memory-source-runs.js';
import { InMemorySourceSettings } from '../../../../test/support/in-memory-source-settings.js';
import type { RunStatus } from '../../domain/source-run.js';
import { FindSourceStatesUseCase } from './find-source-states.use-case.js';

const at = (time: string) => new Date(`2026-03-10T${time}:00-04:00`);

describe('FindSourceStatesUseCase', () => {
  let runs: InMemorySourceRuns;
  let settings: InMemorySourceSettings;

  beforeEach(() => {
    runs = new InMemorySourceRuns();
    settings = new InMemorySourceSettings();
  });

  function save(sourceId: string, time: string, status: RunStatus, found = 0) {
    return runs.save({
      sourceId,
      startedAt: at(time),
      finishedAt: at(time),
      status,
      found,
      added: 0,
      updated: 0,
      closed: 0,
      reopened: 0,
      error: null,
      isManual: false,
    });
  }

  const find = (...ids: string[]) =>
    new FindSourceStatesUseCase(
      ids.map((id) => new ControlledSource(id)),
      runs,
      settings,
    ).execute();

  it('tells the incident and the last ok run of each source, in order', async () => {
    await save('a', '07:00', 'ok', 5);
    await save('b', '07:00', 'ok', 1);
    await save('a', '11:00', 'empty');
    await save('b', '11:00', 'ok', 3);
    expect(await find('b', 'a', 'never-read')).toEqual([
      {
        sourceId: 'b',
        name: 'b.example.com',
        incident: null,
        lastOk: { id: 4, found: 3 },
      },
      {
        sourceId: 'a',
        name: 'a.example.com',
        incident: { id: 3, startedAt: at('11:00'), problem: 'empty' },
        lastOk: { id: 1, found: 5 },
      },
      {
        sourceId: 'never-read',
        name: 'never-read.example.com',
        incident: null,
        lastOk: null,
      },
    ]);
  });

  it('leaves out a source that is not in the list any more', async () => {
    await save('removed', '07:00', 'empty');
    expect(await find()).toEqual([]);
  });

  it('leaves out a source that is off, whatever happened before', async () => {
    await save('a', '07:00', 'ok', 5);
    await save('a', '11:00', 'empty');
    await settings.save('a', { enabled: false, changedAt: at('11:30') });
    expect((await find('a', 'b')).map(({ sourceId }) => sourceId)).toEqual([
      'b',
    ]);
  });

  it('starts again when it is on: only the new reads are an incident', async () => {
    await save('a', '07:00', 'ok', 5);
    await save('a', '11:00', 'empty');
    await settings.save('a', { enabled: false, changedAt: at('11:30') });
    await settings.save('a', { enabled: true, changedAt: at('14:00') });
    expect(await find('a')).toMatchObject([
      { incident: null, lastOk: { id: 1, found: 5 } },
    ]);

    await save('a', '15:00', 'empty');
    expect(await find('a')).toMatchObject([
      { incident: { id: 3, startedAt: at('15:00') } },
    ]);
  });
});
