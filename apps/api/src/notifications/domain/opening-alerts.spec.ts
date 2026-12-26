import { describe, expect, it } from 'vitest';
import {
  findOpeningAlerts,
  type OpeningAlert,
  type PendingOpening,
} from './opening-alerts.js';

const FIRST_OK = new Date('2026-03-10T07:00:00-04:00');
const LATER = new Date('2026-03-10T11:00:00-04:00');

function pending(
  id: number,
  changes: Partial<PendingOpening> = {},
): PendingOpening {
  return {
    id,
    sourceId: 'source:a',
    title: `Vacante ${id}`,
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${id}`,
    firstSeenAt: LATER,
    ...changes,
  };
}

/** Each message as its kind and the ids of its openings. */
function idsOf(alerts: OpeningAlert[]) {
  return alerts.map((alert) => [
    alert.kind,
    ...alert.openings.map((o) => o.id),
  ]);
}

describe('findOpeningAlerts', () => {
  const firstOkRuns = new Map([
    ['source:a', FIRST_OK],
    ['source:b', LATER],
  ]);

  function find(openings: PendingOpening[], anyNotified = true) {
    return findOpeningAlerts({ pending: openings, firstOkRuns, anyNotified });
  }

  it('has nothing to say without pending openings', () => {
    expect(find([])).toEqual([]);
    expect(find([], false)).toEqual([]);
  });

  it('gives its own message to each opening seen after the first ok run', () => {
    expect(idsOf(find([pending(2), pending(1)]))).toEqual([
      ['opening', 1],
      ['opening', 2],
    ]);
  });

  it('puts together the openings of the first ok run of their source', () => {
    const openings = [
      pending(4, { sourceId: 'source:b' }),
      pending(3),
      pending(2, { firstSeenAt: FIRST_OK }),
      pending(1, { firstSeenAt: new Date(FIRST_OK.getTime() + 1) }),
    ];
    expect(idsOf(find(openings))).toEqual([
      ['summary', 4, 2],
      ['opening', 1],
      ['opening', 3],
    ]);
  });

  it('puts together what was stored before any ok run was saved', () => {
    const openings = [
      pending(2, { sourceId: 'source:c' }),
      pending(1, { firstSeenAt: new Date('2026-03-09T07:00:00-04:00') }),
    ];
    expect(idsOf(find(openings))).toEqual([['summary', 2, 1]]);
  });

  it('puts everything together when nothing was ever notified', () => {
    const openings = [pending(2), pending(1, { firstSeenAt: FIRST_OK })];
    expect(idsOf(find(openings, false))).toEqual([['summary', 2, 1]]);
    expect(idsOf(find([pending(1)], false))).toEqual([['summary', 1]]);
  });

  it('has the content of the message, with its days in La Paz', () => {
    const [alert] = find([
      pending(7, {
        title: 'Desarrollador <Java> & "SQL"',
        // Still 28 February in La Paz, which is 4 hours behind UTC.
        postedAt: new Date('2026-03-01T03:59:59Z'),
        closesAt: new Date('2026-04-01T23:59:59-04:00'),
      }),
    ]);
    expect(alert).toEqual({
      kind: 'opening',
      openings: [
        {
          id: 7,
          title: 'Desarrollador <Java> & "SQL"',
          company: 'Empresa Inventada',
          city: 'COCHABAMBA',
          postedOn: '28/02/2026',
          closesOn: '01/04/2026',
          url: 'https://example.com/7',
        },
      ],
    });
  });

  it('has no closing day when the source does not publish it', () => {
    expect(find([pending(1)])[0]?.openings[0]?.closesOn).toBeNull();
  });
});
