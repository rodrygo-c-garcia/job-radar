import { beforeEach, describe, expect, it } from 'vitest';
import { defer } from '../../../../test/support/deferred.js';
import type { StoredOpening } from '../../../openings/application/ports/opening-reader.port.js';
import type { Analysis } from '../../domain/analysis.js';
import type { CandidateProfile } from '../../domain/candidate-profile.js';
import type { JobReading } from '../../domain/job-reading.js';
import type {
  AttemptHistory,
  NewAttempt,
  StoredAttempt,
} from '../ports/attempt-history.port.js';
import type {
  JobReader,
  ReadingFailureKind,
  ReadingResult,
  TokenUsage,
} from '../ports/job-reader.port.js';
import { contentVersionOf } from '../content-version.js';
import { AnalyzeOpeningsUseCase } from './analyze-openings.use-case.js';
import { SaveAnalysisUseCase } from './save-analysis.use-case.js';

const START = new Date('2026-03-10T11:30:00-04:00');
const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const TOKENS: TokenUsage = { input: 5000, output: 700, thought: 0 };

function stored(
  id: number,
  changes: Partial<StoredOpening> = {},
): StoredOpening {
  return {
    id,
    sourceId: 'source:a',
    externalId: `${id}`,
    title: `Desarrollador ${id}`,
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    country: 'BO',
    remote: false,
    description: `Texto inventado ${id}.`,
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${id}`,
    topic: 'development',
    acceptedPlace: true,
    firstSeenAt: START,
    closedAt: null,
    ...changes,
  };
}

const profile: CandidateProfile = {
  target: 'Backend',
  yearsOfExperience: 3,
  degree: 'Titulada',
  cities: ['Cochabamba'],
  modalities: ['Remoto'],
  strong: ['Java'],
  domain: [],
  alsoUsed: [],
  familiarOnly: [],
  notConfirmed: ['Go'],
  limits: [],
  languages: { spanish: 'Nativo', english: 'B1' },
  experience: [],
  education: [],
  skills: [],
  cases: [],
};

const reading: JobReading = {
  requirements: [
    {
      text: 'Java',
      kind: 'technology',
      importance: 'required',
      isMain: true,
      status: 'met',
      evidence: 'Java en Empresa Inventada',
    },
  ],
  role: 'backend',
  level: 'unknown',
  yearsRequired: null,
  isPaid: null,
  reason: 'Pide lo que ya usa.',
  warnings: [],
  cvHighlights: [],
  bestCase: null,
};

const read = (changes: Partial<JobReading> = {}): ReadingResult => ({
  status: 'read',
  reading: { ...reading, ...changes },
  tokens: TOKENS,
});

const fail = (
  kind: ReadingFailureKind,
  reason: string = kind,
): ReadingResult => ({
  status: 'failed',
  kind,
  reason,
  tokens: null,
});

/** The analyses and the requests, as the database keeps them. */
class Database implements AttemptHistory {
  analyses: Analysis[] = [];
  attempts: (NewAttempt & StoredAttempt & { tokens: TokenUsage | null })[] = [];
  /** Rejects the next calls with this error. */
  startError: Error | null = null;
  finishError: Error | null = null;
  saveError: Error | null = null;

  async save(analysis: Analysis): Promise<void> {
    if (this.saveError) throw this.saveError;
    this.analyses = [
      ...this.analyses.filter((one) => !isSame(one, analysis)),
      analysis,
    ];
  }

  readonly analysesPort = {
    save: (analysis: Analysis) => this.save(analysis),
    find: async (versions: Parameters<typeof isSame>[0]) =>
      this.analyses.find((one) => isSame(one, versions)) ?? null,
    findVersions: async (ids: readonly number[]) =>
      this.analyses.filter(({ openingId }) => ids.includes(openingId)),
  };

  async start(attempt: NewAttempt): Promise<number> {
    if (this.startError) throw this.startError;
    this.attempts.push({ ...attempt, result: 'unfinished', tokens: null });
    return this.attempts.length - 1;
  }

  async finish(
    id: number,
    result: StoredAttempt['result'],
    tokens: TokenUsage | null,
  ): Promise<void> {
    if (this.finishError) throw this.finishError;
    Object.assign(this.attempts[id]!, { result, tokens });
  }

  async find(ids: readonly number[], version: string) {
    return this.attempts.filter(
      ({ openingId, profileVersion }) =>
        ids.includes(openingId) && profileVersion === version,
    );
  }

  async countSince(time: Date): Promise<number> {
    return this.attempts.filter(({ attemptedAt }) => attemptedAt >= time)
      .length;
  }
}

function isSame(
  one: { openingId: number; profileVersion: string; contentVersion: string },
  other: typeof one,
): boolean {
  return (
    one.openingId === other.openingId &&
    one.profileVersion === other.profileVersion &&
    one.contentVersion === other.contentVersion
  );
}

describe('AnalyzeOpeningsUseCase', () => {
  let openings: StoredOpening[];
  let database: Database;
  let now: Date;
  let collection: { isRunning: boolean };
  let profileVersion: string;
  /** The openings asked for, in order. */
  let asked: number[];
  let events: string[];
  let answer: (id: number, stop?: AbortSignal) => Promise<ReadingResult>;
  let useCase: AnalyzeOpeningsUseCase;

  beforeEach(() => {
    openings = [stored(7)];
    database = new Database();
    now = START;
    collection = { isRunning: false };
    profileVersion = 'p1';
    asked = [];
    events = [];
    answer = async () => read();
    useCase = create();
  });

  /** Again, it is a restart: only the database remembers. */
  function create(): AnalyzeOpeningsUseCase {
    const reader: JobReader = {
      model: 'some-model',
      read: (content, _, stop) => {
        // The attempt goes first, so the request is counted whatever happens.
        expect(database.attempts.at(-1)?.result).toBe('unfinished');
        const { id } = openings.find((one) => one.title === content.title)!;
        asked.push(database.attempts.at(-1)!.openingId);
        return answer(id, stop);
      },
    };
    const time = () => now;
    return new AnalyzeOpeningsUseCase({
      listOpenings: {
        execute: async (filters) => {
          const items = openings.filter(
            (one) =>
              (filters.status !== 'open' || one.closedAt === null) &&
              (!filters.topics || filters.topics.includes(one.topic)) &&
              (filters.acceptedPlace === undefined ||
                filters.acceptedPlace === one.acceptedPlace),
          );
          return { items, total: items.length };
        },
      },
      findOpenings: {
        // In another order, as the database can do it.
        execute: async (ids) =>
          openings.filter(({ id }) => ids.includes(id)).toReversed(),
      },
      collection,
      reader,
      profile: { version: profileVersion, profile, caseUrls: new Map() },
      analyses: database.analysesPort,
      saveAnalysis: new SaveAnalysisUseCase(database.analysesPort, time),
      attempts: database,
      reporter: {
        analyzed: (ids, { score, level }, corrections, tokens) =>
          events.push(
            `analyzed ${ids.join('+')} ${score} ${level} ${JSON.stringify(corrections)} ${tokens?.input}`,
          ),
        reused: (id, from) => events.push(`reused ${id} from ${from}`),
        failed: (ids, kind, reason, left) =>
          events.push(`failed ${ids.join('+')} ${kind} ${reason} ${left}`),
        settingsFailed: (reason) => events.push(`settings ${reason}`),
        dayFull: (max) => events.push(`day full ${max}`),
      },
      now: time,
    });
  }

  const round = () => useCase.execute();
  const later = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };
  const edit = (id: number, description: string) => {
    openings = openings.map((one) =>
      one.id === id ? { ...one, description } : one,
    );
  };
  const results = () => database.attempts.map(({ result }) => result);
  const analyzedIds = () => database.analyses.map(({ openingId }) => openingId);
  /** Whether the current analysis of an opening is of what it says now. */
  const isUpToDate = (id: number) => {
    const current = database.analyses.findLast((one) => one.openingId === id);
    return (
      current?.profileVersion === profileVersion &&
      current.contentVersion ===
        contentVersionOf(openings.find((one) => one.id === id)!)
    );
  };

  /** The same job in two sources. */
  const twin = (id: number, source: string, changes = {}) =>
    stored(id, { sourceId: source, title: 'Desarrollador Java', ...changes });

  describe('which openings', () => {
    it('reads the newest first, one at a time, until none is left', async () => {
      openings = [stored(9), stored(8), stored(7)];
      let current = 0;
      answer = async () => {
        expect(++current).toBe(1);
        await Promise.resolve();
        current--;
        return read();
      };
      await round();
      expect(asked).toEqual([9, 8, 7]);
      expect(results()).toEqual(['read', 'read', 'read']);
      await round();
      expect(asked).toHaveLength(3);
    });

    it('reads only open ones of its topics in an accepted place', async () => {
      openings = [
        stored(1, { closedAt: START }),
        stored(2, { topic: 'qa' }),
        stored(3, { topic: 'other' }),
        stored(4, { acceptedPlace: false }),
        stored(5, { topic: 'data' }),
        stored(6),
      ];
      await round();
      expect(asked).toEqual([5, 6]);
    });

    it('saves the analysis and the request with their versions', async () => {
      await round();
      const versions = {
        openingId: 7,
        profileVersion: 'p1',
        contentVersion: contentVersionOf(openings[0]!),
        model: 'some-model',
      };
      expect(database.analyses).toEqual([
        {
          ...versions,
          yearsOfExperience: 3,
          reading,
          score: 100,
          level: 'apply',
          rulesVersion: 1,
          analyzedAt: START,
        },
      ]);
      // Nothing of the content.
      expect(database.attempts).toEqual([
        { ...versions, result: 'read', tokens: TOKENS, attemptedAt: START },
      ]);
    });

    it('corrects the reading and tells how many times', async () => {
      const [java] = reading.requirements;
      answer = async () =>
        read({
          requirements: [{ ...java!, text: 'Go' }],
          bestCase: 'does-not-exist',
        });
      await round();
      expect(database.analyses[0]?.reading).toMatchObject({
        requirements: [{ text: 'Go', status: 'missing', evidence: '' }],
        bestCase: null,
      });
      expect(events).toEqual([
        'analyzed 7 25 low {"notConfirmed":1,"withoutEvidence":0,"unknownCase":1,"impossibleYears":0} 5000',
      ]);
    });

    it('reads again a posting that was edited, once', async () => {
      await round();
      edit(7, 'Ahora pide 5 años.');
      await round();
      await round();
      expect(asked).toEqual([7, 7]);
      expect(database.analyses).toHaveLength(2);
      expect(isUpToDate(7)).toBe(true);
    });

    it('reads everything open again with a new profile, newest first', async () => {
      openings = [stored(9), stored(8), stored(7)];
      await round();
      openings[1] = stored(8, { closedAt: now });
      profileVersion = 'p2';
      useCase = create();
      answer = async (id) => {
        // The old ones stay until the new one arrives.
        expect(analyzedIds()).toContain(id);
        return read();
      };
      await round();
      expect(asked).toEqual([9, 8, 7, 9, 7]);
      expect(database.analyses).toHaveLength(5);
    });

    it('does not ask again when the change is undone', async () => {
      const original = openings[0]!.description;
      await round();
      edit(7, 'Otro texto.');
      await round();
      edit(7, original);
      await round();
      await round();
      expect(asked).toHaveLength(2);
      expect(isUpToDate(7)).toBe(true);
      expect(events.slice(2)).toEqual(['reused 7 from 7']);
    });

    it('keeps the reading of one that closes meanwhile', async () => {
      answer = async () => {
        openings = [stored(7, { closedAt: now })];
        return read();
      };
      await round();
      await round();
      expect(asked).toEqual([7]);
      expect(analyzedIds()).toEqual([7]);
    });

    it('reads again one that changes meanwhile', async () => {
      answer = async () => {
        if (asked.length === 1) edit(7, 'Cambió mientras se leía.');
        return read();
      };
      await round();
      expect(asked).toEqual([7, 7]);
      expect(database.analyses.map((one) => one.contentVersion)).toEqual([
        contentVersionOf(stored(7)),
        contentVersionOf(openings[0]!),
      ]);
    });
  });

  describe('twins', () => {
    it('are read once, and both have the analysis', async () => {
      openings = [twin(9, 'source:b'), twin(7, 'source:a')];
      await round();
      await round();
      expect(asked).toEqual([9]);
      expect(analyzedIds()).toEqual([9, 7]);
      expect(isUpToDate(9) && isUpToDate(7)).toBe(true);
      expect(events).toEqual([expect.stringMatching(/^analyzed 9\+7 100 /)]);
    });

    it('that arrive later take the analysis of the first', async () => {
      openings = [twin(7, 'source:a')];
      await round();
      later(DAY_MS);
      openings = [
        twin(9, 'source:b', { description: 'Otro texto.' }),
        ...openings,
      ];
      await round();
      expect(asked).toEqual([7]);
      expect(isUpToDate(9)).toBe(true);
      expect(database.analyses[1]).toMatchObject({
        openingId: 9,
        score: 100,
        model: 'some-model',
        analyzedAt: now,
      });
      expect(events[1]).toBe('reused 9 from 7');

      // And keep it when the first one closes.
      openings[1] = twin(7, 'source:a', { closedAt: now });
      await round();
      expect(asked).toEqual([7]);
    });

    it('are read once more with a new profile', async () => {
      openings = [twin(9, 'source:b'), twin(7, 'source:a')];
      await round();
      profileVersion = 'p2';
      useCase = create();
      await round();
      expect(asked).toEqual([9, 9]);
      expect(isUpToDate(9) && isUpToDate(7)).toBe(true);
    });

    it('are read again when one is edited, only for that one', async () => {
      openings = [twin(9, 'source:b'), twin(7, 'source:a')];
      await round();
      edit(7, 'Ahora pide 5 años.');
      await round();
      expect(asked).toEqual([9, 7]);
      expect(database.analyses).toHaveLength(3);
      expect(isUpToDate(9) && isUpToDate(7)).toBe(true);
    });

    it('of an opening that already has one do not go with a new equal one', async () => {
      openings = [twin(9, 'source:b'), twin(7, 'source:a')];
      await round();
      // Two equal openings of one source are two jobs.
      openings = [twin(10, 'source:b'), ...openings];
      await round();
      expect(asked).toEqual([9, 10]);
    });

    it('share their attempts', async () => {
      openings = [twin(7, 'source:a')];
      answer = async () => fail('invalid');
      await round();
      openings = [twin(9, 'source:b'), ...openings];
      later(59 * SECOND_MS);
      await round();
      expect(asked).toEqual([7]);
      later(SECOND_MS);
      await round();
      expect(asked).toEqual([7, 9]);
      expect(events.at(-1)).toBe('failed 9+7 invalid invalid 2');
    });
  });

  describe('attempts', () => {
    it('are 4, after 1 minute, 10 minutes and 1 hour, also after a restart', async () => {
      answer = async () => fail('invalid');
      await round();
      for (const wait of [MINUTE_MS, 10 * MINUTE_MS, HOUR_MS]) {
        const before = asked.length;
        later(wait - 1);
        useCase = create();
        await round();
        expect(asked).toHaveLength(before);
        later(1);
        await round();
        expect(asked).toHaveLength(before + 1);
      }
      later(30 * DAY_MS);
      await round();
      expect(asked).toHaveLength(4);
      expect(events.map((one) => one.at(-1))).toEqual(['3', '2', '1', '0']);
      expect(database.analyses).toEqual([]);
    });

    it('start again with another content or profile', async () => {
      answer = async () => fail('refused');
      await round();
      await round();
      expect(asked).toHaveLength(1);
      edit(7, 'Otro texto.');
      await round();
      expect(asked).toHaveLength(2);
      profileVersion = 'p2';
      useCase = create();
      await round();
      expect(asked).toHaveLength(3);
    });

    it.each(['invalid', 'refused'] as const)(
      'that end as %s let the next opening go on',
      async (kind) => {
        openings = [stored(9), stored(7)];
        answer = async (id) => (id === 9 ? fail(kind) : read());
        await round();
        expect(asked).toEqual([9, 7]);
        expect(results()).toEqual([kind, 'read']);
        expect(analyzedIds()).toEqual([7]);
      },
    );

    it('never happen again for a refused one', async () => {
      answer = async () => fail('refused');
      await round();
      later(DAY_MS);
      await round();
      expect(asked).toHaveLength(1);
      expect(events).toEqual(['failed 7 refused refused 0']);
    });

    it('that fail for a while end the round, because the next would too', async () => {
      openings = [stored(9), stored(7)];
      answer = async () => fail('temporary');
      await round();
      expect(asked).toEqual([9]);
      later(MINUTE_MS);
      answer = async () => read();
      await round();
      expect(asked).toEqual([9, 9, 7]);
    });

    it('count when the answer is lost before it is saved', async () => {
      const error = new Error('no database');
      database.saveError = error;
      await expect(round()).rejects.toBe(error);
      expect(results()).toEqual(['unfinished']);
      database.saveError = null;
      useCase = create();
      await round();
      expect(asked).toHaveLength(1);
      later(MINUTE_MS);
      await round();
      // Paid twice.
      expect(results()).toEqual(['unfinished', 'read']);
      expect(analyzedIds()).toEqual([7]);
    });

    it('are not repeated when only the end of the request is not saved', async () => {
      const error = new Error('no database');
      database.finishError = error;
      await expect(round()).rejects.toBe(error);
      database.finishError = null;
      later(DAY_MS);
      await round();
      expect(asked).toHaveLength(1);
      expect(analyzedIds()).toEqual([7]);
    });

    it('are not made when they cannot be counted', async () => {
      const error = new Error('no database');
      database.startError = error;
      await expect(round()).rejects.toBe(error);
      expect(asked).toEqual([]);
    });
  });

  describe('a failure of the settings', () => {
    beforeEach(() => {
      openings = [stored(9), stored(7)];
      answer = async () => fail('settings', 'wrong key');
    });

    it('stops everything for an hour, and it is said once', async () => {
      await round();
      later(HOUR_MS - 1);
      await round();
      expect(asked).toEqual([9]);
      for (let hour = 0; hour < 5; hour++) {
        later(HOUR_MS);
        await round();
      }
      expect(asked).toEqual([9, 9, 9, 9, 9, 9]);
      expect(events).toEqual(['settings wrong key']);

      // It was not an attempt of the opening.
      answer = async () => read();
      later(HOUR_MS);
      await round();
      expect(analyzedIds()).toEqual([9, 7]);

      openings = [stored(10)];
      answer = async () => fail('settings', 'wrong key');
      await round();
      expect(events.filter((one) => one.startsWith('settings'))).toHaveLength(
        2,
      );
    });

    it('waits also when its attempt cannot be saved', async () => {
      database.finishError = new Error('no database');
      await expect(round()).rejects.toThrow();
      database.finishError = null;
      await round();
      expect(asked).toHaveLength(1);
    });

    it('is tried again after a restart, which can bring new settings', async () => {
      await round();
      useCase = create();
      answer = async () => read();
      await round();
      expect(analyzedIds()).toEqual([9, 7]);
    });
  });

  describe('the limit of a day', () => {
    beforeEach(() => {
      now = new Date('2026-03-10T23:00:00-04:00');
      openings = Array.from({ length: 105 }, (_, index) => stored(index + 1));
    });

    it('is 100 requests of any kind, said once, until midnight in La Paz', async () => {
      answer = async (id) => (id === 1 ? fail('refused') : read());
      await round();
      expect(asked).toHaveLength(100);
      const isLimit = (event: string) => event.startsWith('day full');
      expect(events.filter(isLimit)).toEqual(['day full 100']);

      later(HOUR_MS - 1);
      await round();
      expect(asked).toHaveLength(100);
      expect(events.filter(isLimit)).toHaveLength(1);

      later(1);
      await round();
      expect(asked).toHaveLength(105);
      expect(events.filter(isLimit)).toHaveLength(1);
    });

    it('remains after a restart, and is said again another day', async () => {
      await round();
      useCase = create();
      await round();
      expect(asked).toHaveLength(100);
      later(HOUR_MS);
      openings = Array.from({ length: 101 }, (_, index) =>
        stored(index + 1000),
      );
      await round();
      expect(asked).toHaveLength(200);
      expect(events.filter((one) => one.startsWith('day full'))).toHaveLength(
        3,
      );
    });

    it('is not told when nothing is pending', async () => {
      openings = openings.slice(0, 100);
      await round();
      await round();
      expect(events.some((one) => one.startsWith('day full'))).toBe(false);
    });
  });

  describe('when it runs', () => {
    beforeEach(() => {
      openings = [stored(9), stored(7)];
    });

    it('does nothing during a collection, nor goes on when one starts', async () => {
      collection.isRunning = true;
      await round();
      expect(asked).toEqual([]);

      collection.isRunning = false;
      answer = async () => {
        collection.isRunning = true;
        return read();
      };
      await round();
      expect(asked).toEqual([9]);
      expect(results()).toEqual(['read']);
    });

    it('does one round at a time', async () => {
      const result = defer<ReadingResult>();
      answer = () => result.promise;
      const first = round();
      await round();
      result.resolve(read());
      await first;
      expect(asked).toEqual([9, 7]);
    });

    it('waits for the current request to stop, and skips the rest', async () => {
      const started = defer<void>();
      const result = defer<ReadingResult>();
      answer = (_, stop) => {
        started.resolve();
        expect(stop?.aborted).toBe(false);
        return result.promise;
      };
      const running = round();
      await started.promise;
      const stopped = useCase.stop(HOUR_MS);
      result.resolve(read());
      await stopped;
      await running;
      expect(asked).toEqual([9]);
      expect(analyzedIds()).toEqual([9]);
      await round();
      expect(asked).toEqual([9]);
    });

    it('gives up on a request that takes too long to stop', async () => {
      const started = defer<void>();
      answer = (_, stop) => {
        started.resolve();
        return new Promise((resolve) => {
          stop?.addEventListener('abort', () =>
            resolve(fail('temporary', 'stopped')),
          );
        });
      };
      const running = round();
      await started.promise;
      await useCase.stop(10);
      await running;
      expect(results()).toEqual(['temporary']);
      expect(events).toEqual(['failed 9 temporary stopped 3']);
    });

    it('can stop when nothing runs', async () => {
      await useCase.stop(HOUR_MS);
    });
  });
});
