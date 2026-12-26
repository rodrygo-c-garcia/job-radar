import { beforeEach, describe, expect, it } from 'vitest';
import { ControlledSource } from '../../../../test/support/controlled-source.js';
import { InMemorySourceRuns } from '../../../../test/support/in-memory-source-runs.js';
import type { RunStatus } from '../../domain/source-run.js';
import { FindSourceStatesUseCase } from './find-source-states.use-case.js';

const at = (time: string) => new Date(`2026-03-10T${time}:00-04:00`);

describe('FindSourceStatesUseCase', () => {
  let runs: InMemorySourceRuns;

  beforeEach(() => {
    runs = new InMemorySourceRuns();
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
    });
  }

  const find = (...ids: string[]) =>
    new FindSourceStatesUseCase(
      ids.map((id) => new ControlledSource(id)),
      runs,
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
});
