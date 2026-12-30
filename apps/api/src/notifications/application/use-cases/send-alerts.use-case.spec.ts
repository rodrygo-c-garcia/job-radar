import { beforeEach, describe, expect, it } from 'vitest';
import { defer } from '../../../../test/support/deferred.js';
import { ListOpeningsUseCase } from '../../../openings/application/use-cases/list-openings.use-case.js';
import type {
  FoundOpenings,
  OpeningFilters,
  OpeningReader,
  StoredOpening,
} from '../../../openings/application/ports/opening-reader.port.js';
import type {
  ExplainedMatch,
  FoundMatches,
} from '../../../analysis/application/use-cases/find-matches.use-case.js';
import type { SourceState } from '../../../collection/application/use-cases/find-source-states.use-case.js';
import type { Alert } from '../../domain/alert.js';
import type { AlertReporter } from '../ports/alert-reporter.port.js';
import type {
  NotificationHistory,
  OpeningNotification,
  SourceNotification,
} from '../ports/notification-history.port.js';
import type { Delivery, Notifier } from '../ports/notifier.port.js';
import { SendAlertsUseCase } from './send-alerts.use-case.js';

const FIRST_OK = new Date('2026-03-10T07:00:00-04:00');
const LATER = new Date('2026-03-10T11:00:00-04:00');
const NOW = new Date('2026-03-10T11:01:00-04:00');
const MINUTE_MS = 60_000;

function stored(
  id: number,
  changes: Partial<StoredOpening> = {},
): StoredOpening {
  return {
    id,
    sourceId: 'source:a',
    externalId: `${id}`,
    title: `Vacante ${id}`,
    company: 'Empresa Inventada',
    location: 'COCHABAMBA',
    country: 'BO',
    remote: false,
    description: 'Texto inventado.',
    postedAt: new Date('2026-03-01T12:00:00Z'),
    closesAt: null,
    url: `https://example.com/${id}`,
    topic: 'development',
    acceptedPlace: true,
    firstSeenAt: LATER,
    closedAt: null,
    ...changes,
  };
}

/** An up to date analysis with this score. */
const scored = (score: number): Partial<FoundMatches['openings'][number]> => ({
  isUpToDate: true,
  match: {
    score,
    level: score >= 75 ? 'apply' : score >= 50 ? 'try' : 'low',
    brakes: [],
    requirements: [],
    jobLevel: 'unknown',
    yearsRequired: null,
    yearsOfExperience: 3,
    reason: '',
    warnings: [],
    workplace: null,
  } satisfies ExplainedMatch,
});

/** Knows only the filters that the alerts use. */
class InMemoryReader implements OpeningReader {
  openings: StoredOpening[] = [];

  find(filters: OpeningFilters): Promise<FoundOpenings> {
    const { status, topics, acceptedPlace } = filters;
    const items = this.openings.filter(
      (opening) =>
        (status !== 'open' || opening.closedAt === null) &&
        (!topics || topics.includes(opening.topic)) &&
        (acceptedPlace === undefined ||
          opening.acceptedPlace === acceptedPlace),
    );
    return Promise.resolve({ items, total: items.length });
  }

  findById(): Promise<null> {
    return Promise.resolve(null);
  }
}

class InMemoryHistory implements NotificationHistory {
  saved: OpeningNotification[] = [];
  savedSources: SourceNotification[] = [];
  /** Rejects the next saves with this error. */
  error: Error | null = null;

  findNotifiedOpenings() {
    return Promise.resolve(
      new Map(this.saved.map((one) => [one.openingId, one.status])),
    );
  }

  findFirstTime() {
    const times = this.saved.map(({ createdAt }) => createdAt.getTime());
    return Promise.resolve(
      times.length > 0 ? new Date(Math.min(...times)) : null,
    );
  }

  saveOpenings(notifications: OpeningNotification[]): Promise<void> {
    if (this.error) return Promise.reject(this.error);
    this.saved.push(...notifications);
    return Promise.resolve();
  }

  findSourceNotifications(): Promise<SourceNotification[]> {
    return Promise.resolve([...this.savedSources]);
  }

  saveSources(notifications: SourceNotification[]): Promise<void> {
    if (this.error) return Promise.reject(this.error);
    this.savedSources.push(...notifications);
    return Promise.resolve();
  }
}

/** With the twins of each opening and its score, as "opening 1+2 (95)". */
const textOf = (alert: Alert) => {
  const about =
    'openings' in alert
      ? alert.openings.map(
          ({ id, twins, match }) =>
            [id, ...twins.map((twin) => twin.id)].join('+') +
            (match ? ` (${match.score})` : ''),
        )
      : alert.sources.map(({ sourceId }) => sourceId);
  return `${alert.kind} ${about.join(',')}`;
};

/** Answers in order what the test wants, and then accepts everything. */
class FakeNotifier implements Notifier {
  readonly sent: string[] = [];
  readonly cities: string[] = [];
  answers: (Delivery | Promise<Delivery>)[] = [];
  /** How many openings fit in a summary. */
  room = Infinity;

  async send(alert: Alert): Promise<Delivery> {
    this.sent.push(textOf(alert));
    if ('openings' in alert) {
      this.cities.push(...alert.openings.map(({ city }) => city));
    }
    const delivery = await (this.answers.shift() ?? { status: 'accepted' });
    if (alert.kind !== 'summary' || delivery.status === 'failed') {
      return delivery;
    }
    const leftOut = alert.openings.slice(this.room).map(({ id }) => id);
    return { ...delivery, leftOut };
  }
}

class RecordingReporter implements AlertReporter {
  readonly events: string[] = [];

  accepted(alert: Alert): void {
    this.events.push(`accepted ${textOf(alert)}`);
  }

  rejected(alert: Alert, reason: string): void {
    this.events.push(`rejected ${textOf(alert)}: ${reason}`);
  }

  leftOut(openingIds: readonly number[]): void {
    this.events.push(`left out ${openingIds.join(',')}`);
  }

  repeated(openingId: number, notifiedId: number): void {
    this.events.push(`repeated ${openingId} of ${notifiedId}`);
  }

  failed(reason: string): void {
    this.events.push(`failed: ${reason}`);
  }
}

describe('SendAlertsUseCase', () => {
  let now: Date;
  let reader: InMemoryReader;
  let history: InMemoryHistory;
  let notifier: FakeNotifier;
  let reporter: RecordingReporter;
  let collection: { isRunning: boolean };
  let pauses: number[];
  let duringPause: () => void;
  let sources: SourceState[];
  /** Off by default, so nothing waits for a score. */
  let analysis: {
    isOn: boolean;
    /** By the id of the opening. */
    found: Map<number, Partial<FoundMatches['openings'][number]>>;
  };
  let sendAlerts: SendAlertsUseCase;

  beforeEach(() => {
    now = NOW;
    reader = new InMemoryReader();
    history = new InMemoryHistory();
    notifier = new FakeNotifier();
    reporter = new RecordingReporter();
    collection = { isRunning: false };
    pauses = [];
    duringPause = () => undefined;
    sources = [];
    analysis = { isOn: false, found: new Map() };
    sendAlerts = create();
  });

  /** Another one on the same history is like a restart of the app. */
  function create() {
    return new SendAlertsUseCase({
      listOpenings: new ListOpeningsUseCase(reader),
      findFirstOkRuns: {
        execute: () =>
          Promise.resolve(
            new Map([
              ['source:a', FIRST_OK],
              ['source:b', FIRST_OK],
            ]),
          ),
      },
      findSourceStates: { execute: () => Promise.resolve(sources) },
      findMatches: {
        execute: (ids) =>
          Promise.resolve({
            isOn: analysis.isOn,
            openings: ids.map((openingId) => ({
              openingId,
              match: null,
              isUpToDate: false,
              triedAt: null,
              hasRequestsLeft: analysis.isOn,
              ...analysis.found.get(openingId),
            })),
          }),
      },
      collection,
      notifier,
      history,
      reporter,
      now: () => now,
      pause: (ms) => {
        pauses.push(ms);
        duringPause();
        return Promise.resolve();
      },
    });
  }

  /** An old notification, so the next openings are not a first summary. */
  function notifyBefore(openingId = 1000) {
    history.saved.push({ openingId, status: 'accepted', createdAt: FIRST_OK });
  }

  const savedNow = () =>
    history.saved
      .filter(({ createdAt }) => createdAt !== FIRST_OK)
      .map(({ openingId, status }) => `${openingId} ${status}`);

  describe('which openings', () => {
    it('sends only the open ones of an alert topic in an accepted place', async () => {
      notifyBefore();
      reader.openings = [
        stored(1),
        stored(2, { topic: 'qa' }),
        stored(3, { topic: 'data' }),
        stored(4, { topic: 'other' }),
        stored(5, { acceptedPlace: false }),
        stored(6, { closedAt: LATER }),
      ];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 3', 'opening 1']);
    });

    it('sends nothing about QA, neither alone nor in the first summary', async () => {
      reader.openings = [stored(2, { topic: 'qa' }), stored(1)];
      await sendAlerts.execute();
      reader.openings.unshift(stored(3, { topic: 'qa' }));
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 1']);
      expect(savedNow()).toEqual(['1 accepted']);
    });

    it('sends each one once, also after a restart', async () => {
      notifyBefore();
      reader.openings = [stored(1)];
      await sendAlerts.execute();
      await sendAlerts.execute();
      await create().execute();
      expect(notifier.sent).toEqual(['opening 1']);
      expect(history.saved.at(-1)).toEqual({
        openingId: 1,
        status: 'accepted',
        createdAt: NOW,
      });
    });

    it('says the country of the ones that are not of Bolivia', async () => {
      notifyBefore();
      const remote = { country: 'CL', location: '', remote: true };
      reader.openings = [
        stored(3, { ...remote, acceptedFrom: ['latam'] }),
        stored(2, { ...remote, location: 'Santiago' }),
        stored(1, { location: 'LATAM', remote: true }),
      ];
      await sendAlerts.execute();
      expect(notifier.cities).toEqual([
        'Latam',
        'Santiago, Chile, Remoto',
        'Remoto, LATAM',
      ]);
    });

    it('does not send one again when only its date changes', async () => {
      notifyBefore();
      for (const postedAt of [LATER, null, FIRST_OK]) {
        reader.openings = [stored(1, { postedAt })];
        await sendAlerts.execute();
      }
      expect(notifier.sent).toEqual(['opening 1']);
    });

    it('sends nothing when nothing is pending', async () => {
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      expect(reporter.events).toEqual([]);
    });
  });

  describe('summary', () => {
    it('has everything pending the first time, and saves each opening', async () => {
      reader.openings = [stored(2), stored(1, { firstSeenAt: FIRST_OK })];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 2,1']);
      expect(savedNow()).toEqual(['2 accepted', '1 accepted']);
      expect(reporter.events).toEqual(['accepted summary 2,1']);
    });

    it('goes before the messages of one opening', async () => {
      notifyBefore();
      reader.openings = [
        stored(3),
        stored(2, { sourceId: 'source:new' }),
        stored(1, { firstSeenAt: FIRST_OK }),
      ];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 2,1', 'opening 3']);
    });

    it('is still one after a first try that failed', async () => {
      reader.openings = [stored(2), stored(1)];
      notifier.answers = [{ status: 'failed', reason: 'no network' }];
      await sendAlerts.execute();
      expect(history.saved).toEqual([]);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 2,1', 'summary 2,1']);
    });
  });

  describe('summary in several messages', () => {
    /** From 1, as the list gives them: any order is good here. */
    const jobs = (count: number, from = 1) =>
      Array.from({ length: count }, (_, index) => stored(from + index));
    const savedAs = (status: OpeningNotification['status']) =>
      history.saved
        .filter((one) => one.status === status)
        .map(({ openingId }) => openingId);
    const idsFrom = (first: number, last: number) =>
      Array.from({ length: last - first + 1 }, (_, index) => first + index);
    /** How many openings each message had to tell. */
    const sizes = () =>
      notifier.sent.map((text) => text.split(' ')[1]?.split(',').length);

    beforeEach(() => {
      notifier.room = 40;
    });

    it.each([
      [0, [], 0],
      [1, [1], 0],
      [40, [40], 0],
      [41, [41, 1], 0],
      [80, [80, 40], 0],
      [120, [120, 80, 40], 0],
      [121, [121, 81, 41], 1],
      [200, [200, 160, 120], 80],
    ])(
      'tells %i jobs once each, in 3 messages at most',
      async (count, expected, leftOut) => {
        reader.openings = jobs(count);
        await sendAlerts.execute();
        await sendAlerts.execute();
        await create().execute();
        expect(sizes()).toEqual(expected);
        expect(pauses).toEqual(expected.slice(1).map(() => 1000));
        const told = count - leftOut;
        expect(savedAs('accepted')).toEqual(idsFrom(1, told));
        expect(savedAs('left-out')).toEqual(idsFrom(told + 1, count));
        expect(
          reporter.events.filter((text) => text.startsWith('left out')),
        ).toEqual(
          leftOut > 0 ? [`left out ${idsFrom(told + 1, count).join(',')}`] : [],
        );
      },
    );

    it('tells in each message and in the log only what it had', async () => {
      notifier.room = 2;
      reader.openings = jobs(3);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 1,2,3', 'summary 3']);
      expect(reporter.events).toEqual([
        'accepted summary 1,2',
        'accepted summary 3',
      ]);
    });

    it('goes on after a message that failed, with the same limit', async () => {
      reader.openings = jobs(200);
      const failed = { status: 'failed', reason: 'no network' } as const;
      notifier.answers = [{ status: 'accepted' }, failed];
      await sendAlerts.execute();
      expect(savedAs('accepted')).toEqual(idsFrom(1, 40));
      await sendAlerts.execute();
      expect(sizes()).toEqual([200, 160, 160, 120]);
      expect(savedAs('accepted')).toEqual(idsFrom(1, 120));
      expect(savedAs('left-out')).toEqual(idsFrom(121, 200));
    });

    it('does not repeat after a restart in the middle, nor sends one by one', async () => {
      reader.openings = jobs(100);
      duringPause = () => void sendAlerts.stop();
      await sendAlerts.execute();
      duringPause = () => undefined;
      now = new Date(NOW.getTime() + MINUTE_MS);
      await create().execute();
      expect(sizes()).toEqual([100, 60, 20]);
      expect(savedAs('accepted')).toEqual(idsFrom(1, 100));
    });

    it('does not repeat one that could not be saved', async () => {
      reader.openings = jobs(41);
      history.error = new Error('no database');
      await expect(sendAlerts.execute()).rejects.toThrow('no database');
      history.error = null;
      await sendAlerts.execute();
      expect(sizes()).toEqual([41, 1]);
      expect(savedAs('accepted')).toEqual(idsFrom(1, 41));
    });

    it('rejects only what the message had', async () => {
      reader.openings = jobs(41);
      notifier.answers = [{ status: 'rejected', reason: 'bad text' }];
      await sendAlerts.execute();
      expect(savedAs('rejected')).toEqual(idsFrom(1, 40));
      expect(savedAs('accepted')).toEqual([41]);
    });

    it('gives its own 3 messages to the summary of another source', async () => {
      reader.openings = jobs(100);
      const failed = { status: 'failed', reason: 'no network' } as const;
      notifier.answers = [{ status: 'accepted' }, { status: 'accepted' }];
      notifier.answers.push(failed);
      await sendAlerts.execute();
      expect(savedAs('accepted')).toHaveLength(80);
      reader.openings.push(
        ...jobs(100, 101).map((one) => ({ ...one, sourceId: 'source:new' })),
      );
      await sendAlerts.execute();
      expect(sizes()).toEqual([100, 60, 20, 120, 80, 40]);
      expect(savedAs('left-out')).toEqual([]);
    });

    it('takes the twins of a job with it', async () => {
      notifier.room = 1;
      const twin = (id: number, title: string, sourceId = 'source:a') =>
        stored(id, { title, sourceId });
      reader.openings = ['A', 'B', 'C', 'D'].flatMap((title, index) => [
        twin(2 * index + 1, title),
        twin(2 * index + 2, title, 'source:b'),
      ]);
      await sendAlerts.execute();
      expect(savedAs('accepted')).toEqual([1, 2, 3, 4, 5, 6]);
      expect(savedAs('left-out')).toEqual([7, 8]);

      // Nobody saw it, so another source of the same job is news.
      reader.openings.push(
        stored(9, {
          title: 'D',
          sourceId: 'source:c',
          firstSeenAt: new Date(NOW.getTime() + MINUTE_MS),
        }),
      );
      await sendAlerts.execute();
      expect(notifier.sent.slice(3)).toEqual(['summary 9']);
    });
  });

  describe('the first read of a source, with the analysis', () => {
    const hours = (count: number) =>
      (now = new Date(FIRST_OK.getTime() + count * 60 * MINUTE_MS));
    const first = { firstSeenAt: FIRST_OK };

    beforeEach(() => {
      analysis.isOn = true;
    });

    it('waits for every score, also through a restart', async () => {
      reader.openings = [stored(2, first), stored(1, first)];
      analysis.found.set(1, scored(95));
      hours(0);
      await sendAlerts.execute();
      hours(30);
      await sendAlerts.execute();
      await create().execute();
      expect(notifier.sent).toEqual([]);

      analysis.found.set(2, scored(60));
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 2 (60),1 (95)']);
    });

    it('goes out without a score after 48 hours', async () => {
      reader.openings = [stored(1, first)];
      hours(0);
      await sendAlerts.execute();
      hours(47.9);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      hours(48);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 1']);
    });

    it('goes out after 30 minutes when no request is left', async () => {
      reader.openings = [stored(1, first)];
      analysis.found.set(1, { hasRequestsLeft: false });
      hours(0);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      hours(0.5);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 1']);
    });

    it('does not make a new opening wait more than 30 minutes', async () => {
      notifyBefore();
      reader.openings = [stored(2), stored(1, first)];
      hours(4);
      await sendAlerts.execute();
      hours(4.5);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 2']);
    });

    it('does not wait with the analysis off', async () => {
      analysis.isOn = false;
      reader.openings = [stored(1, first)];
      hours(0);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 1']);
    });
  });

  describe('with the analysis', () => {
    /** Minutes after LATER, when the openings are first seen. */
    const at = (minutes: number) =>
      (now = new Date(LATER.getTime() + minutes * MINUTE_MS));

    beforeEach(() => {
      analysis.isOn = true;
      notifyBefore();
    });

    it('sends the ones that fit, with their score, and saves only those', async () => {
      reader.openings = [stored(3), stored(2), stored(1)];
      analysis.found = new Map([
        [1, scored(95)],
        [2, scored(45)],
        [3, scored(60)],
      ]);
      await sendAlerts.execute();
      at(10_000);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1 (95)', 'opening 3 (60)']);
      expect(savedNow()).toEqual(['1 accepted', '3 accepted']);
      expect(reporter.events).toHaveLength(2);
    });

    it('waits for the score, and sends it as soon as it arrives', async () => {
      reader.openings = [stored(1)];
      await sendAlerts.execute();
      at(2);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      expect(savedNow()).toEqual([]);

      analysis.found.set(1, scored(95));
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1 (95)']);
    });

    it('goes out without a score 30 minutes after it was first seen, also through a restart', async () => {
      reader.openings = [stored(1)];
      await sendAlerts.execute();
      analysis.found.set(1, { triedAt: NOW });
      at(20);
      sendAlerts = create();
      await sendAlerts.execute();
      at(29);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);

      at(30);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1']);

      // The score that arrives later is not news.
      analysis.found.set(1, scored(95));
      await sendAlerts.execute();
      expect(notifier.sent).toHaveLength(1);
    });

    it('goes out at once after a restart when its requests failed long ago', async () => {
      reader.openings = [stored(1)];
      analysis.found.set(1, { triedAt: NOW });
      at(31);
      await create().execute();
      expect(notifier.sent).toEqual(['opening 1']);
    });

    it('gives 30 minutes to the old openings when the analysis is turned on', async () => {
      reader.openings = [stored(2), stored(1)];
      at(10_000);
      await sendAlerts.execute();
      at(10_029);
      analysis.found.set(1, scored(45));
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      at(10_030);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 2']);
    });

    it('waits again when the analysis of an old low one is outdated', async () => {
      reader.openings = [stored(1)];
      analysis.found.set(1, scored(45));
      at(100);
      await sendAlerts.execute();
      analysis.found.set(1, { ...scored(45), isUpToDate: false });
      await sendAlerts.execute();
      at(129);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);

      analysis.found.set(1, scored(45));
      await sendAlerts.execute();
      // Outdated again, so its time starts again.
      at(200);
      analysis.found.set(1, { ...scored(45), isUpToDate: false });
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      at(230);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1']);
    });

    it('sends a low one when its score rises, once', async () => {
      reader.openings = [stored(1)];
      analysis.found.set(1, scored(45));
      await sendAlerts.execute();
      analysis.found.set(1, scored(60));
      await sendAlerts.execute();
      analysis.found.set(1, scored(95));
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1 (60)']);
    });

    it('sends at once without a score when the analysis is off, but not a low one', async () => {
      analysis.isOn = false;
      reader.openings = [stored(2), stored(1)];
      analysis.found.set(2, scored(45));
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1']);
    });

    it('sends nothing about one that closes while it waits', async () => {
      reader.openings = [stored(1)];
      await sendAlerts.execute();
      reader.openings = [stored(1, { closedAt: LATER })];
      at(31);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
    });

    it('sends the score of the moment of each message', async () => {
      reader.openings = [stored(3), stored(2), stored(1)];
      for (const id of [1, 2, 3]) analysis.found.set(id, scored(60));
      duringPause = () => {
        analysis.found.set(2, scored(45));
        analysis.found.set(3, scored(95));
      };
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1 (60)', 'opening 3 (95)']);
      expect(savedNow()).toEqual(['1 accepted', '3 accepted']);
    });

    it('sends the first summary once, when no opening waits', async () => {
      history.saved = [];
      reader.openings = [stored(4), stored(3), stored(2), stored(1)];
      analysis.found = new Map([
        [1, scored(95)],
        [2, scored(45)],
      ]);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      analysis.found.set(3, scored(60));
      at(30);
      await sendAlerts.execute();
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 4,3 (60),1 (95)']);
      expect(savedNow()).toEqual(['4 accepted', '3 accepted', '1 accepted']);
    });

    it('uses the analysis of any twin, and saves both', async () => {
      const twins = [1, 2].map((id) =>
        stored(id, { title: 'Backend', sourceId: `source:${id}` }),
      );
      reader.openings = twins;
      analysis.found.set(2, scored(95));
      await sendAlerts.execute();
      // As twins of a source without an ok run, they are not news.
      expect(notifier.sent).toEqual(['summary 1+2 (95)']);
      expect(savedNow()).toEqual(['1 accepted', '2 accepted']);
    });

    it('does not wait for the score of a job that was already told', async () => {
      history.saved = [];
      notifyBefore(1);
      reader.openings = [
        stored(2, { title: 'Backend', sourceId: 'source:b' }),
        stored(1, { title: 'Backend' }),
      ];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      expect(savedNow()).toEqual(['2 repeated']);
    });
  });

  describe('a job in two sources', () => {
    /** Equal ones, so the source is what makes them twins or not. */
    const job = (id: number, sourceId: string, changes = {}) =>
      stored(id, { title: 'Senior Data Analyst', sourceId, ...changes });
    const a = (id: number, changes = {}) => job(id, 'source:a', changes);
    const b = (id: number, changes = {}) => job(id, 'source:b', changes);

    it('shares the message when it is found together, and saves both', async () => {
      notifyBefore();
      reader.openings = [b(3), stored(2), a(1)];
      await sendAlerts.execute();
      await create().execute();
      expect(notifier.sent).toEqual(['opening 2', 'opening 3+1']);
      expect(savedNow()).toEqual(['2 accepted', '3 accepted', '1 accepted']);
    });

    it('shares the line of the first summary, and saves both', async () => {
      reader.openings = [b(3), stored(2), a(1)];
      await sendAlerts.execute();
      await create().execute();
      expect(notifier.sent).toEqual(['summary 3+1,2']);
      expect(savedNow()).toEqual(['3 accepted', '1 accepted', '2 accepted']);
    });

    it('sends nothing for one that appears later, and saves it as repeated', async () => {
      notifyBefore();
      reader.openings = [a(1)];
      await sendAlerts.execute();
      reader.openings = [b(2), a(1)];
      await sendAlerts.execute();
      await sendAlerts.execute();
      await create().execute();
      expect(notifier.sent).toEqual(['opening 1']);
      expect(history.saved.at(-1)).toEqual({
        openingId: 2,
        status: 'repeated',
        createdAt: NOW,
      });
      expect(savedNow()).toEqual(['1 accepted', '2 repeated']);
      expect(reporter.events).toEqual([
        'accepted opening 1',
        'repeated 2 of 1',
      ]);
    });

    it('leaves out of the summary of a new source what was already sent', async () => {
      notifyBefore(1);
      const fromNew = { sourceId: 'source:new' };
      reader.openings = [stored(4, fromNew), stored(3, fromNew), a(1)];
      reader.openings.push(job(2, 'source:new'));
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 4,3']);
      expect(savedNow()).toEqual(['2 repeated', '4 accepted', '3 accepted']);
    });

    it('knows a notified twin that would not be alerted now', async () => {
      notifyBefore(1);
      reader.openings = [b(2), a(1, { topic: 'other' })];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
      expect(savedNow()).toEqual(['2 repeated']);
    });

    it('is told again when its notified twin already closed', async () => {
      notifyBefore(1);
      reader.openings = [b(2), a(1, { closedAt: LATER })];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 2']);
      expect(savedNow()).toEqual(['2 accepted']);
    });

    it('is told when Telegram rejected its twin, which nobody saw', async () => {
      notifyBefore();
      history.saved.push({
        openingId: 1,
        status: 'rejected',
        createdAt: FIRST_OK,
      });
      reader.openings = [b(2), a(1)];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 2']);
    });

    it('is told for each equal opening of one source', async () => {
      notifyBefore();
      reader.openings = [b(3), a(2), a(1)];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1', 'opening 3+2']);

      // The one of the other source already has its twin.
      reader.openings.unshift(a(4));
      await sendAlerts.execute();
      expect(notifier.sent.slice(2)).toEqual(['opening 4']);
    });

    it('is still one after a try that failed, also if the twin came later', async () => {
      notifyBefore();
      reader.openings = [a(1)];
      notifier.answers = [{ status: 'failed', reason: 'no network' }];
      await sendAlerts.execute();
      reader.openings = [b(2), a(1)];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1', 'opening 2+1']);
      expect(savedNow()).toEqual(['2 accepted', '1 accepted']);
    });

    it('is rejected whole', async () => {
      notifyBefore();
      reader.openings = [b(2), a(1)];
      notifier.answers = [{ status: 'rejected', reason: 'bad text' }];
      await sendAlerts.execute();
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 2+1']);
      expect(savedNow()).toEqual(['2 rejected', '1 rejected']);
    });

    it('stays silent when the repeated one could not be saved', async () => {
      notifyBefore(1);
      reader.openings = [b(2), a(1)];
      history.error = new Error('no database');
      await expect(sendAlerts.execute()).rejects.toThrow('no database');
      expect(reporter.events).toEqual([]);
      history.error = null;
      await create().execute();
      expect(notifier.sent).toEqual([]);
      expect(savedNow()).toEqual(['2 repeated']);
    });
  });

  describe('while a collection runs', () => {
    it('sends nothing, until the next check after it ends', async () => {
      reader.openings = [stored(1)];
      collection.isRunning = true;
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);

      collection.isRunning = false;
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['summary 1']);
    });

    it('sends nothing if it started while the openings were read', async () => {
      reader.openings = [stored(1)];
      const checking = sendAlerts.execute();
      collection.isRunning = true;
      await checking;
      expect(notifier.sent).toEqual([]);
    });

    it('leaves the rest of the messages for later', async () => {
      notifyBefore();
      reader.openings = [stored(2), stored(1)];
      duringPause = () => (collection.isRunning = true);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1']);

      collection.isRunning = false;
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1', 'opening 2']);
    });
  });

  it('sends one by one, with a pause of a second between them', async () => {
    notifyBefore();
    reader.openings = [stored(3), stored(2), stored(1)];
    const first = defer<Delivery>();
    notifier.answers = [first.promise];
    const sending = sendAlerts.execute();
    await new Promise((resolve) => setImmediate(resolve));
    expect(notifier.sent).toEqual(['opening 1']);
    expect(savedNow()).toEqual([]);

    first.resolve({ status: 'accepted' });
    await sending;
    expect(notifier.sent).toEqual(['opening 1', 'opening 2', 'opening 3']);
    expect(pauses).toEqual([1000, 1000]);
  });

  describe('failures', () => {
    beforeEach(() => {
      notifyBefore();
      reader.openings = [stored(3), stored(2), stored(1)];
    });

    it('stops the round and tries again at the next one', async () => {
      notifier.answers = [
        { status: 'accepted' },
        { status: 'failed', reason: 'no network' },
      ];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1', 'opening 2']);
      expect(savedNow()).toEqual(['1 accepted']);

      await sendAlerts.execute();
      expect(notifier.sent.slice(2)).toEqual(['opening 2', 'opening 3']);
      expect(savedNow()).toEqual(['1 accepted', '2 accepted', '3 accepted']);
    });

    it('waits as long as the channel asked', async () => {
      notifier.answers = [
        {
          status: 'failed',
          reason: 'too many messages',
          retryAfterMs: 2.5 * MINUTE_MS,
        },
      ];
      await sendAlerts.execute();
      for (const minutes of [1, 2]) {
        now = new Date(NOW.getTime() + minutes * MINUTE_MS);
        await sendAlerts.execute();
      }
      expect(notifier.sent).toHaveLength(1);

      now = new Date(NOW.getTime() + 3 * MINUTE_MS);
      await sendAlerts.execute();
      expect(notifier.sent).toHaveLength(4);
    });

    it('saves a message rejected by its content and goes on', async () => {
      notifier.answers = [{ status: 'rejected', reason: 'bad text' }];
      await sendAlerts.execute();
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1', 'opening 2', 'opening 3']);
      expect(savedNow()).toEqual(['1 rejected', '2 accepted', '3 accepted']);
      expect(reporter.events[0]).toBe('rejected opening 1: bad text');
    });

    it('tells a problem once, and again only if it changes or comes back', async () => {
      const token = { status: 'failed', reason: 'wrong token' } as const;
      const network = { status: 'failed', reason: 'no network' } as const;
      const accepted = { status: 'accepted' } as const;
      notifier.answers = [token, token, token, network, accepted, network];
      for (let round = 0; round < 5; round++) await sendAlerts.execute();
      expect(reporter.events).toEqual([
        'failed: wrong token',
        'failed: no network',
        'accepted opening 1',
        'failed: no network',
      ]);
      expect(savedNow()).toEqual(['1 accepted']);
    });

    it('does not repeat an accepted message that could not be saved', async () => {
      const error = new Error('no database');
      history.error = error;
      await expect(sendAlerts.execute()).rejects.toBe(error);
      await expect(sendAlerts.execute()).rejects.toBe(error);
      expect(notifier.sent).toEqual(['opening 1']);

      history.error = null;
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1', 'opening 2', 'opening 3']);
      expect(savedNow()).toEqual(['1 accepted', '2 accepted', '3 accepted']);
    });
  });

  describe('sources', () => {
    const working = (sourceId: string, lastOkId: number): SourceState => ({
      sourceId,
      name: `${sourceId}.example.com`,
      incident: null,
      lastOk: { id: lastOkId, found: 1 },
    });
    const down = (sourceId: string, incidentId: number): SourceState => ({
      ...working(sourceId, incidentId - 1),
      incident: { id: incidentId, startedAt: LATER, problem: 'failed' },
    });
    const savedSources = () =>
      history.savedSources.map(
        ({ kind, sourceId, incidentId, status }) =>
          `${kind} ${sourceId} ${incidentId} ${status}`,
      );

    it('warns once and tells the recovery once, also after a restart', async () => {
      sources = [down('a', 2), working('b', 3)];
      await sendAlerts.execute();
      await sendAlerts.execute();
      await create().execute();
      expect(notifier.sent).toEqual(['source-down a']);
      expect(history.savedSources).toEqual([
        {
          kind: 'source-down',
          sourceId: 'a',
          incidentId: 2,
          status: 'accepted',
          createdAt: NOW,
        },
      ]);

      sources = [working('a', 9), working('b', 3)];
      await create().execute();
      await create().execute();
      expect(notifier.sent).toEqual(['source-down a', 'source-recovered a']);
      expect(savedSources()).toEqual([
        'source-down a 2 accepted',
        'source-recovered a 2 accepted',
      ]);
    });

    it('go after the openings, with the same pause', async () => {
      notifyBefore();
      reader.openings = [stored(2), stored(1)];
      sources = [down('a', 2)];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([
        'opening 1',
        'opening 2',
        'source-down a',
      ]);
      expect(pauses).toEqual([1000, 1000]);
    });

    it('are checked after the openings went out', async () => {
      notifyBefore();
      reader.openings = [stored(2), stored(1)];
      sources = [down('a', 2)];
      duringPause = () => (sources = [working('a', 9)]);
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['opening 1', 'opening 2']);
    });

    it('do not turn the first openings into separate messages', async () => {
      sources = [down('a', 2)];
      await sendAlerts.execute();
      reader.openings = [stored(2), stored(1)];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['source-down a', 'summary 2,1']);
    });

    it('wait while a collection runs', async () => {
      sources = [down('a', 2)];
      collection.isRunning = true;
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);

      collection.isRunning = false;
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['source-down a']);
    });

    it('are tried again when Telegram fails, and only if still down', async () => {
      sources = [down('a', 2), down('b', 3)];
      notifier.answers = [{ status: 'failed', reason: 'no network' }];
      await sendAlerts.execute();
      expect(savedSources()).toEqual([]);

      sources = [working('a', 9), down('b', 3)];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['source-down a,b', 'source-down b']);
      expect(savedSources()).toEqual(['source-down b 3 accepted']);
    });

    it('are not repeated when the message could not be saved', async () => {
      sources = [down('a', 2), down('b', 3)];
      history.error = new Error('no database');
      await expect(sendAlerts.execute()).rejects.toThrow('no database');
      history.error = null;
      // The source recovers before the warning is saved.
      sources = [working('a', 9), down('b', 3)];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['source-down a,b', 'source-recovered a']);
      expect(savedSources()).toEqual([
        'source-down a 2 accepted',
        'source-down b 3 accepted',
        'source-recovered a 2 accepted',
      ]);
    });

    it('repeat at most one message after a crash before saving it', async () => {
      sources = [down('a', 2)];
      history.error = new Error('no database');
      await expect(sendAlerts.execute()).rejects.toThrow('no database');
      history.error = null;
      // Without `stop`: the first one never had another chance to save.
      await create().execute();
      await create().execute();
      expect(notifier.sent).toEqual(['source-down a', 'source-down a']);
      expect(savedSources()).toEqual(['source-down a 2 accepted']);
    });

    it('are not repeated when Telegram rejects the text', async () => {
      sources = [down('a', 2)];
      notifier.answers = [{ status: 'rejected', reason: 'bad text' }];
      await sendAlerts.execute();
      sources = [working('a', 9)];
      await sendAlerts.execute();
      expect(notifier.sent).toEqual(['source-down a']);
      expect(savedSources()).toEqual(['source-down a 2 rejected']);
      expect(reporter.events).toEqual(['rejected source-down a: bad text']);
    });
  });

  it('does nothing while another round is running', async () => {
    notifyBefore();
    reader.openings = [stored(1)];
    const answer = defer<Delivery>();
    notifier.answers = [answer.promise];
    const first = sendAlerts.execute();
    await sendAlerts.execute();
    answer.resolve({ status: 'accepted' });
    await first;
    expect(notifier.sent).toEqual(['opening 1']);
  });

  describe('stop', () => {
    it('waits for the current message to be saved and skips the rest', async () => {
      notifyBefore();
      reader.openings = [stored(2), stored(1)];
      const answer = defer<Delivery>();
      notifier.answers = [answer.promise];
      const sending = sendAlerts.execute();
      await new Promise((resolve) => setImmediate(resolve));

      let stopped = false;
      const stopping = sendAlerts.stop().then(() => (stopped = true));
      await new Promise((resolve) => setImmediate(resolve));
      expect(stopped).toBe(false);

      answer.resolve({ status: 'accepted' });
      await stopping;
      await sending;
      expect(notifier.sent).toEqual(['opening 1']);
      expect(savedNow()).toEqual(['1 accepted']);
    });

    it('ends at once when nothing runs, and nothing starts later', async () => {
      reader.openings = [stored(1)];
      await sendAlerts.stop();
      await sendAlerts.execute();
      expect(notifier.sent).toEqual([]);
    });

    it('does not fail because of the round that was running', async () => {
      reader.openings = [stored(1)];
      const answer = defer<Delivery>();
      notifier.answers = [answer.promise];
      const sending = sendAlerts.execute();
      await new Promise((resolve) => setImmediate(resolve));
      const stopping = sendAlerts.stop();
      history.error = new Error('no database');
      answer.resolve({ status: 'accepted' });
      await expect(sending).rejects.toThrow('no database');
      await expect(stopping).resolves.toBeUndefined();
    });

    it('saves what the database refused before, so it is not repeated', async () => {
      notifyBefore();
      reader.openings = [stored(1)];
      history.error = new Error('no database');
      await expect(sendAlerts.execute()).rejects.toThrow('no database');
      history.error = null;
      await sendAlerts.stop();
      await create().execute();
      expect(notifier.sent).toEqual(['opening 1']);
    });
  });
});
