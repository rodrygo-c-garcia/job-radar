import { describe, expect, it } from 'vitest';
import {
  findSourceAlerts,
  type NotifiedIncident,
  type WatchedSource,
} from './source-alerts.js';

const START = new Date('2026-03-10T07:00:00-04:00');

/** The ids of the runs tell what happened before and what later. */
const working = (
  sourceId: string,
  lastOkId: number,
  found = 1,
): WatchedSource => ({
  sourceId,
  name: `${sourceId}.example.com`,
  incident: null,
  lastOk: { id: lastOkId, found },
});
const down = (
  sourceId: string,
  incidentId: number,
  problem: 'failed' | 'empty' = 'failed',
): WatchedSource => ({
  ...working(sourceId, incidentId - 1),
  incident: { id: incidentId, startedAt: START, problem },
});
const notified = (
  kind: NotifiedIncident['kind'],
  sourceId: string,
  incidentId: number,
  status: NotifiedIncident['status'] = 'accepted',
): NotifiedIncident => ({ kind, sourceId, incidentId, status });

/** Each message as its kind and the incidents that it tells. */
const find = (sources: WatchedSource[], before: NotifiedIncident[] = []) =>
  findSourceAlerts(sources, before).map((alert) => [
    alert.kind,
    ...alert.sources.map((one) => `${one.sourceId} ${one.incidentId}`),
  ]);

describe('findSourceAlerts', () => {
  it('has nothing to say when every source works', () => {
    expect(find([])).toEqual([]);
    expect(
      find([working('a', 1), { ...working('b', 1), lastOk: null }]),
    ).toEqual([]);
  });

  it('puts in one message every source that is down, with its content', () => {
    expect(
      findSourceAlerts(
        [down('a', 2), working('b', 3), down('c', 4, 'empty')],
        [],
      ),
    ).toEqual([
      {
        kind: 'source-down',
        sources: [
          {
            sourceId: 'a',
            incidentId: 2,
            name: 'a.example.com',
            since: '10/03/2026 07:00',
            problem: 'failed',
          },
          {
            sourceId: 'c',
            incidentId: 4,
            name: 'c.example.com',
            since: '10/03/2026 07:00',
            problem: 'empty',
          },
        ],
      },
    ]);
  });

  it('warns once per incident, whatever happened with the message', () => {
    for (const status of ['accepted', 'rejected'] as const) {
      const before = [notified('source-down', 'a', 2, status)];
      expect(find([down('a', 2)], before)).toEqual([]);
      expect(find([down('a', 2, 'empty')], before)).toEqual([]);
    }
  });

  it('warns alone about one that goes down later', () => {
    const before = [notified('source-down', 'a', 2)];
    expect(find([down('a', 2), down('b', 5)], before)).toEqual([
      ['source-down', 'b 5'],
    ]);
  });

  it('tells once that a source it warned about works again', () => {
    const warned = notified('source-down', 'a', 2);
    expect(findSourceAlerts([working('a', 6)], [warned])).toEqual([
      {
        kind: 'source-recovered',
        sources: [
          {
            sourceId: 'a',
            incidentId: 2,
            name: 'a.example.com',
            hasOpenings: true,
          },
        ],
      },
    ]);
    const told = notified('source-recovered', 'a', 2);
    expect(find([working('a', 6)], [warned, told])).toEqual([]);
  });

  it('tells when the source now has no openings', () => {
    const warned = notified('source-down', 'a', 2);
    const [alert] = findSourceAlerts([working('a', 6, 0)], [warned]);
    expect(alert?.sources[0]).toMatchObject({ hasOpenings: false });
  });

  it('says nothing about a recovery that nobody was warned about', () => {
    expect(find([working('a', 6)])).toEqual([]);
    const rejected = notified('source-down', 'a', 2, 'rejected');
    expect(find([working('a', 6)], [rejected])).toEqual([]);
  });

  it('warns again when it goes down after recovering', () => {
    const before = [
      notified('source-down', 'a', 2),
      notified('source-recovered', 'a', 2),
    ];
    expect(find([down('a', 7)], before)).toEqual([['source-down', 'a 7']]);
  });

  it('does not tell an old recovery of a source that is down again', () => {
    const warned = [notified('source-down', 'a', 2)];
    expect(find([down('a', 7)], warned)).toEqual([['source-down', 'a 7']]);

    // Nor after the second one ends, which is the news.
    const both = [notified('source-down', 'a', 7), ...warned];
    expect(find([working('a', 9)], both)).toEqual([
      ['source-recovered', 'a 7'],
    ]);
    const told = notified('source-recovered', 'a', 7);
    expect(find([working('a', 9)], [...both, told])).toEqual([]);
  });

  it('tells the recoveries first, so what is wrong now stays last', () => {
    const before = [notified('source-down', 'a', 2)];
    expect(find([down('b', 5), working('a', 6)], before)).toEqual([
      ['source-recovered', 'a 2'],
      ['source-down', 'b 5'],
    ]);
  });

  it('says nothing about a source that was removed', () => {
    expect(find([], [notified('source-down', 'a', 2)])).toEqual([]);
  });
});
