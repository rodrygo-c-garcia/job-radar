import { describe, expect, it } from 'vitest';
import type { JobMatch } from './job-match.js';
import {
  findOpeningAlerts,
  type OpeningAlert,
  type PendingJob,
  type PendingOpening,
} from './opening-alerts.js';

const FIRST_OK = new Date('2026-03-10T07:00:00-04:00');
const LATER = new Date('2026-03-10T11:00:00-04:00');
const NOW = new Date('2026-03-10T11:01:00-04:00');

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
    abroad: null,
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${id}`,
    topic: 'development',
    firstSeenAt: LATER,
    // As when the analysis is off.
    match: null,
    unreadSince: null,
    hasRequestsLeft: false,
    ...changes,
  };
}

function matchOf(score: number, level: JobMatch['level']): JobMatch {
  return {
    score,
    level,
    brakes: [],
    requirements: [],
    jobLevel: 'unknown',
    yearsRequired: null,
    yearsOfExperience: 3,
    reason: 'Texto de la IA.',
    warnings: [],
    workplace: null,
  };
}

const APPLY = { match: matchOf(95, 'apply') };
const LOW = { match: matchOf(45, 'low') };
const WAITING = { unreadSince: NOW };
/** Seen at the first read, 4 hours ago, and still without a request. */
const WAITING_LONG = {
  firstSeenAt: FIRST_OK,
  unreadSince: FIRST_OK,
  hasRequestsLeft: true,
};

/** Each message as its kind and the ids of its openings, without the twins. */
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

  function findJobs(pending: PendingJob[], anyNotified = true) {
    return findOpeningAlerts({
      pending,
      firstOkRuns,
      firstNotifiedAt: anyNotified ? FIRST_OK : null,
      now: NOW,
    });
  }

  /** Each opening is a job without twins. */
  function find(openings: PendingOpening[], anyNotified = true) {
    return findJobs(
      openings.map((opening) => [opening]),
      anyNotified,
    );
  }

  it('says nothing about an opening whose last day passed', () => {
    const closesAt = new Date('2026-03-09T23:59:59-04:00');
    const today = new Date('2026-03-10T23:59:59-04:00');
    const openings = [
      pending(1, { closesAt }),
      pending(2, { closesAt: today }),
    ];
    expect(idsOf(find(openings))).toEqual([['opening', 2]]);
    expect(idsOf(find(openings, false))).toEqual([['summary', 2]]);
  });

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

  it('puts together what the first message of all left for later', () => {
    const before = new Date(LATER.getTime() - 1);
    const alerts = findOpeningAlerts({
      pending: [[pending(3)], [pending(2, { firstSeenAt: before })]],
      firstOkRuns,
      firstNotifiedAt: LATER,
      now: NOW,
    });
    expect(idsOf(alerts)).toEqual([
      ['summary', 2],
      ['opening', 3],
    ]);
  });

  it('has the content of the message, with its days in La Paz', () => {
    const [alert] = find([
      pending(7, {
        title: 'Desarrollador <Java> & "SQL"',
        // Still 28 February in La Paz, which is 4 hours behind UTC.
        postedAt: new Date('2026-03-01T03:59:59Z'),
        closesAt: new Date('2026-04-01T23:59:59-04:00'),
        topic: 'data',
      }),
    ]);
    expect(alert).toEqual({
      kind: 'opening',
      openings: [
        {
          id: 7,
          title: 'Desarrollador <Java> & "SQL"',
          company: 'Empresa Inventada',
          city: 'Cochabamba',
          topic: 'data',
          posted: { ago: 'hace 10 días', on: '28/02', isRecent: false },
          closes: { on: '01/04', daysLeft: 22 },
          url: 'https://example.com/7',
          twins: [],
          match: null,
        },
      ],
    });
  });

  it('has no posting day when the source does not say it', () => {
    const [alert] = find([pending(1, { postedAt: null })]);
    expect(alert?.openings[0]?.posted).toBeNull();
  });

  it('has no closing day when the source does not publish it', () => {
    expect(find([pending(1)])[0]?.openings[0]?.closes).toBeNull();
  });

  it('writes in normal case a title and a place in capitals, not a company', () => {
    const opening = pending(1, {
      title: 'ANALISTA BI',
      company: 'BATEBOL S.A.',
      location: 'SANTA CRUZ DE LA SIERRA',
    });
    expect(find([opening])[0]?.openings[0]).toMatchObject({
      title: 'Analista BI',
      company: 'BATEBOL S.A.',
      city: 'Santa Cruz de la Sierra',
    });
    expect(opening.title).toBe('ANALISTA BI');
  });

  describe('with the analysis', () => {
    it('has the score of the ones that alert, and skips the rest', () => {
      const alerts = find([
        pending(4),
        pending(3, WAITING),
        pending(2, LOW),
        pending(1, APPLY),
      ]);
      expect(idsOf(alerts)).toEqual([
        ['opening', 1],
        ['opening', 4],
      ]);
      expect(alerts[0]?.openings[0]?.match).toMatchObject({
        score: 95,
        level: 'apply',
        reason: 'Texto de la IA.',
      });
      expect(alerts[1]?.openings[0]?.match).toBeNull();
    });

    it.each([
      ['SANTA CRUZ', 'hybrid', 'Santa Cruz, Híbrido'],
      ['Cochabamba', 'on-site', 'Cochabamba, Presencial'],
      ['LATAM', 'remote', 'Latam, Remoto'],
      ['Santa Cruz', 'unknown', 'Santa Cruz'],
      ['', 'remote', 'Remoto'],
      ['Remoto', 'remote', 'Remoto'],
      ['Remote - LATAM', 'remote', 'Remote - LATAM'],
      ['La Paz (Híbrido)', 'hybrid', 'La Paz (Híbrido)'],
    ] as const)(
      'says with the place "%s" that it is %s',
      (location, mode, city) => {
        const match = {
          ...APPLY.match,
          workplace: { mode, fromBolivia: 'unknown' as const },
        };
        const [alert] = find([pending(1, { location, match })]);
        expect(alert?.openings[0]?.city).toBe(city);
      },
    );

    it.each([
      ['Santiago', 'Chile', null, 'remote', 'Santiago, Chile, Remoto'],
      ['SANTIAGO', 'Chile', null, null, 'Santiago, Chile, Remoto'],
      ['Lima, Perú', null, null, 'remote', 'Lima, Perú, Remoto'],
      ['Remoto', 'Chile', null, 'remote', 'Remoto, Chile'],
      ['', 'Chile', null, 'remote', 'Chile, Remoto'],
      ['', null, 'LATAM', 'remote', 'Remoto, LATAM'],
      ['', null, 'LATAM', null, 'Remoto, LATAM'],
      ['', null, 'LATAM', 'unknown', 'Remoto, LATAM'],
      ['Santiago', null, 'LATAM', 'remote', 'Santiago, Remoto, LATAM'],
      // The AI reads the text, which says more.
      ['Santiago', 'Chile', null, 'hybrid', 'Santiago, Chile, Híbrido'],
    ] as const)(
      'says of another country "%s", %s, %s, %s: "%s"',
      (place, country, region, mode, city) => {
        const abroad = { place, country, region, isRemote: true };
        const workplace = mode && { mode, fromBolivia: 'unknown' as const };
        const match = { ...APPLY.match, workplace };
        const [alert] = find([pending(1, { abroad, match })]);
        expect(alert?.openings[0]?.city).toBe(city);
      },
    );

    it('says only the country without a sign that it is remote', () => {
      const abroad = {
        place: 'Santiago',
        country: 'Chile',
        region: null,
        isRemote: false,
      };
      expect(find([pending(1, { abroad })])[0]?.openings[0]?.city).toBe(
        'Santiago, Chile',
      );
    });

    it('keeps the summary whole until none of its openings waits', () => {
      const old = { firstSeenAt: FIRST_OK };
      const openings = [
        pending(4, APPLY),
        pending(3, { ...old, ...WAITING }),
        pending(2, { ...old, ...LOW }),
        pending(1, { ...old, ...APPLY }),
      ];
      // What is news does not wait for it.
      expect(idsOf(find(openings))).toEqual([['opening', 4]]);
      // Not either when nothing was ever notified.
      expect(idsOf(find(openings, false))).toEqual([['summary', 4]]);
      openings[1] = pending(3, old);
      expect(idsOf(find(openings))).toEqual([
        ['summary', 3, 1],
        ['opening', 4],
      ]);
      expect(idsOf(find(openings, false))).toEqual([['summary', 4, 3, 1]]);
    });

    it('keeps the summary of a first read more than 30 minutes, but no news', () => {
      const openings = [
        pending(3, { ...WAITING_LONG, firstSeenAt: LATER }),
        pending(2, WAITING_LONG),
        pending(1, { firstSeenAt: FIRST_OK, ...APPLY }),
      ];
      const later = new Date(LATER.getTime() + 30 * 60_000);
      const at = (now: Date, firstNotifiedAt: Date | null) =>
        idsOf(
          findOpeningAlerts({
            pending: openings.map((one) => [one] as const),
            firstOkRuns,
            firstNotifiedAt,
            now,
          }),
        );
      expect(at(NOW, FIRST_OK)).toEqual([]);
      expect(at(later, FIRST_OK)).toEqual([['opening', 3]]);
      expect(at(later, null)).toEqual([['summary', 3]]);
    });

    it('does not wait for the first read of another source', () => {
      const sourceId = 'source:b';
      const ofOther = { firstSeenAt: LATER, unreadSince: LATER };
      const openings = [
        pending(4, { ...WAITING_LONG, ...ofOther, sourceId }),
        pending(3, { firstSeenAt: LATER, ...APPLY, sourceId }),
        pending(2, { firstSeenAt: FIRST_OK, ...APPLY }),
      ];
      expect(idsOf(find(openings))).toEqual([['summary', 2]]);
      // One that is in both goes out when any of them is done.
      const twin = pending(5, { firstSeenAt: LATER, ...APPLY, sourceId });
      const both = [pending(1, { firstSeenAt: FIRST_OK, ...APPLY }), twin];
      expect(
        idsOf(
          findJobs([both as never, ...openings.map((one) => [one] as const)]),
        ),
      ).toEqual([['summary', 1, 2]]);
    });

    it('does not keep the summary for one whose last day passed', () => {
      const closesAt = new Date('2026-03-09T23:59:59-04:00');
      const openings = [
        pending(2, { ...WAITING, closesAt }),
        pending(1, APPLY),
      ];
      expect(idsOf(find(openings, false))).toEqual([['summary', 1]]);
    });

    it('has no summary when every opening is low', () => {
      expect(find([pending(1, LOW)], false)).toEqual([]);
    });

    it('uses the score of the twin that has one', () => {
      const twin = pending(2, { sourceId: 'source:b', ...APPLY });
      const [alert] = findJobs([[pending(1, WAITING), twin]]);
      expect(alert?.openings[0]).toMatchObject({
        id: 1,
        match: { score: 95 },
      });
    });
  });

  describe('of a job in two sources', () => {
    const twin = (id: number, changes: Partial<PendingOpening> = {}) =>
      pending(id, { sourceId: 'source:b', firstSeenAt: LATER, ...changes });

    it('is one message about the first opening, with the link of the other', () => {
      const alerts = findJobs([[pending(1), twin(2, { company: 'Otra' })]]);
      expect(alerts).toHaveLength(1);
      expect(alerts[0]?.openings[0]).toMatchObject({
        id: 1,
        company: 'Empresa Inventada',
        url: 'https://example.com/1',
        twins: [{ id: 2, url: 'https://example.com/2' }],
      });
    });

    it('is one opening of the summary', () => {
      const alerts = findJobs([[pending(1), twin(2)], [pending(3)]], false);
      expect(idsOf(alerts)).toEqual([['summary', 1, 3]]);
      expect(alerts[0]?.openings.map(({ twins }) => twins.length)).toEqual([
        1, 0,
      ]);
    });

    it('goes to the summary only if every source already had it', () => {
      const old = pending(1, { firstSeenAt: FIRST_OK });
      const isNew = pending(3);
      expect(
        idsOf(
          findJobs([
            [old, twin(2)],
            [twin(4), isNew],
          ]),
        ),
      ).toEqual([
        ['summary', 1],
        ['opening', 4],
      ]);
    });

    it('has the oldest known date of whoever publishes it', () => {
      const day = (text: string) => new Date(`${text}T12:00:00-04:00`);
      const posted = (...dates: (Date | null)[]) => {
        const [first = null, ...others] = dates;
        const twins = others.map((postedAt, index) =>
          twin(index + 2, { postedAt }),
        );
        const jobs: PendingJob[] = [
          [pending(1, { postedAt: first }), ...twins],
        ];
        return findJobs(jobs)[0]?.openings[0]?.posted;
      };
      const old = { ago: 'hace 1 mes', on: '01/02', isRecent: false };
      expect(posted(day('2026-03-09'), day('2026-02-01'))).toEqual(old);
      expect(posted(day('2026-02-01'), day('2026-03-09'))).toEqual(old);
      expect(posted(null, day('2026-03-09'), day('2026-02-01'))).toEqual(old);
      expect(posted(day('2026-02-01'), null)).toEqual(old);
      expect(posted(null, null)).toBeNull();
    });

    it('has the closing day of whoever publishes it, the first one first', () => {
      const closesAt = new Date('2026-04-01T23:59:59-04:00');
      const later = new Date('2026-05-01T23:59:59-04:00');
      const closing = (first: Date | null, second: Date | null) =>
        findJobs([
          [pending(1, { closesAt: first }), twin(2, { closesAt: second })],
        ])[0]?.openings[0]?.closes?.on;
      expect(closing(null, closesAt)).toBe('01/04');
      expect(closing(later, closesAt)).toBe('01/05');
      expect(closing(null, null)).toBeUndefined();
    });
  });
});
