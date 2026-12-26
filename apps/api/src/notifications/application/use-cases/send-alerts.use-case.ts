import type { FindMatchesUseCase } from '../../../analysis/application/use-cases/find-matches.use-case.js';
import type { CollectSourcesUseCase } from '../../../collection/application/use-cases/collect-sources.use-case.js';
import type { FindFirstOkRunsUseCase } from '../../../collection/application/use-cases/find-first-ok-runs.use-case.js';
import type { FindSourceStatesUseCase } from '../../../collection/application/use-cases/find-source-states.use-case.js';
import { groupSameJobs } from '../../../openings/application/same-job.js';
import type { ListOpeningsUseCase } from '../../../openings/application/use-cases/list-openings.use-case.js';
import type { Alert } from '../../domain/alert.js';
import type { AnalyzedOpening } from '../../domain/alert-decision.js';
import {
  ALERT_TOPICS,
  findOpeningAlerts,
  type OpeningAlert,
  type PendingAlerts,
  type PendingOpening,
  toldOpeningIds,
} from '../../domain/opening-alerts.js';
import {
  findSourceAlerts,
  type SourceAlert,
} from '../../domain/source-alerts.js';
import type { AlertReporter } from '../ports/alert-reporter.port.js';
import type { NotificationHistory } from '../ports/notification-history.port.js';
import type { Notifier } from '../ports/notifier.port.js';

/** Telegram asks for no more than one message per second in a chat. */
const PAUSE_MS = 1_000;

/** A message that will not be sent again. */
interface SentAlert {
  alert: Alert;
  status: 'accepted' | 'rejected';
  createdAt: Date;
}

type UntoldOpening = Omit<PendingOpening, 'match' | 'unreadSince'>;

type UntoldJob = readonly [UntoldOpening, ...UntoldOpening[]];

/** What a round has to tell about the openings, without their scores. */
interface UntoldJobs extends Omit<PendingAlerts, 'pending' | 'now'> {
  /** Newest posting first. */
  jobs: readonly UntoldJob[];
}

export interface SendAlertsDependencies {
  listOpenings: Pick<ListOpeningsUseCase, 'execute'>;
  findFirstOkRuns: Pick<FindFirstOkRunsUseCase, 'execute'>;
  findSourceStates: Pick<FindSourceStatesUseCase, 'execute'>;
  findMatches: Pick<FindMatchesUseCase, 'execute'>;
  collection: Pick<CollectSourcesUseCase, 'isRunning'>;
  notifier: Notifier;
  history: NotificationHistory;
  reporter: AlertReporter;
  now: () => Date;
  pause: (ms: number) => Promise<unknown>;
}

/** Tells the candidate the news of the openings and the sources, once each. */
export class SendAlertsUseCase {
  private running: Promise<void> | null = null;
  private stopping = false;
  /** The last message, while the history cannot save it. */
  private unsaved: SentAlert | null = null;
  private retryAt: Date | null = null;
  private lastProblem: string | null = null;
  /**
   * When each pending opening was first found without an up to date analysis,
   * by its id. Only here: after a restart, one that the AI was never asked for
   * has its time again.
   */
  private unreadSince: ReadonlyMap<number, Date> = new Map();

  constructor(private readonly dependencies: SendAlertsDependencies) {}

  /**
   * One round, so it can be called often. It sends what is pending according
   * to what is stored, and leaves the rest for the next round when a message
   * fails. Does nothing while another round or a collection runs, or after
   * `stop`. Rejects only when the database fails.
   */
  async execute(): Promise<void> {
    if (this.stopping || this.running) return;
    this.running = this.sendPending();
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }

  /** Waits for the message being sent and skips the rest, for good. */
  async stop(): Promise<void> {
    this.stopping = true;
    // Whoever started the round gets its error.
    await this.running?.catch(() => undefined);
    // The last chance: after a restart it would send them again.
    await this.saveSent().catch(() => undefined);
  }

  private async sendPending(): Promise<void> {
    const { collection, notifier, now, pause } = this.dependencies;
    // First of all: without it, the same message would be sent again.
    await this.saveSent();
    if (this.retryAt && now() < this.retryAt) return;
    if (collection.isRunning) return;

    let untold = await this.findUntold();
    let next = await this.findNext(untold);
    let isFirst = true;
    while (next) {
      if (!isFirst) {
        await pause(PAUSE_MS);
        // Again: a score can arrive or change while the others are sent.
        next = await this.findNext(untold);
        if (!next) return;
      }
      isFirst = false;
      const alert = next;
      // A collection may have started, and it can add openings to a summary.
      if (this.stopping || collection.isRunning) return;

      const delivery = await notifier.send(alert);
      if (delivery.status === 'failed') {
        this.postpone(delivery.reason, delivery.retryAfterMs);
        return;
      }
      this.lastProblem = null;
      this.unsaved = { alert, status: delivery.status, createdAt: now() };
      if (delivery.status === 'accepted') {
        this.dependencies.reporter.accepted(alert);
      } else {
        this.dependencies.reporter.rejected(alert, delivery.reason);
      }
      await this.saveSent();
      if (alert.kind === 'opening' || alert.kind === 'summary') {
        const told = new Set(toldOpeningIds(alert));
        const jobs = untold.jobs.filter(([first]) => !told.has(first.id));
        untold = { ...untold, jobs };
      }
      next = await this.findNext(untold);
    }
  }

  /** With the scores and the sources of now. The sources go last. */
  private async findNext(untold: UntoldJobs): Promise<Alert | null> {
    const [opening] = await this.findOpeningAlerts(untold);
    if (opening) return opening;
    const [source] = await this.findSourceAlerts();
    return source ?? null;
  }

  /**
   * The jobs of one round, decided at its start. Otherwise a message of the
   * round could take the twin of another job that is still to be sent.
   */
  private async findUntold(): Promise<UntoldJobs> {
    const { listOpenings, findFirstOkRuns, history } = this.dependencies;
    const { items } = await listOpenings.execute({
      status: 'open',
      topics: ALERT_TOPICS,
      acceptedPlace: true,
    });
    const notified = await history.findNotifiedOpenings();
    const anyNotified = notified.size > 0;
    const pending = items.filter(({ id }) => !notified.has(id));
    if (pending.length === 0) {
      return { jobs: [], firstOkRuns: new Map(), anyNotified };
    }

    // A twin counts while it is open, even if today it would not be alerted.
    // Nobody saw a rejected one.
    const open = await listOpenings.execute({ status: 'open' });
    const seen = open.items.filter(({ id }) =>
      ['accepted', 'repeated'].includes(notified.get(id) ?? ''),
    );
    // Those first, so each one of them is in a different job or with its twin.
    const jobs = groupSameJobs([...seen, ...pending]);
    type Job = (typeof jobs)[number];
    const isNotified = ([first]: Job) => notified.has(first.id);
    await this.saveRepeated(
      jobs
        .filter(isNotified)
        .flatMap(([first, ...twins]) =>
          twins
            .filter(({ id }) => !notified.has(id))
            .map(({ id }) => ({ id, notifiedId: first.id })),
        ),
    );
    // They only have pending openings, and the search gave those of ALERT_TOPICS.
    const isUntold = (job: Job): job is Job & UntoldJob => !isNotified(job);
    return {
      jobs: jobs.filter(isUntold),
      firstOkRuns: await findFirstOkRuns.execute(),
      anyNotified,
    };
  }

  private async findOpeningAlerts({
    jobs,
    ...round
  }: UntoldJobs): Promise<OpeningAlert[]> {
    if (jobs.length === 0) {
      this.unreadSince = new Map();
      return [];
    }
    const analyzed = await this.findAnalyzed(jobs.flat());
    return findOpeningAlerts({
      ...round,
      pending: jobs.map(([first, ...twins]) => [
        { ...first, ...analyzed(first) },
        ...twins.map((twin) => ({ ...twin, ...analyzed(twin) })),
      ]),
      now: this.dependencies.now(),
    });
  }

  /** Gives what the analysis knows now of each one of these openings. */
  private async findAnalyzed(
    openings: readonly UntoldOpening[],
  ): Promise<(opening: UntoldOpening) => AnalyzedOpening> {
    const { findMatches, now } = this.dependencies;
    const { isOn, openings: found } = await findMatches.execute(
      openings.map(({ id }) => id),
    );
    const byId = new Map(found.map((one) => [one.openingId, one]));
    const time = now();
    const unread = openings.filter(({ id }) => !byId.get(id)?.isUpToDate);
    this.unreadSince = new Map(
      unread.map(({ id }) => [id, this.unreadSince.get(id) ?? time]),
    );

    return ({ id, firstSeenAt }) => {
      const analysis = byId.get(id);
      if (analysis?.isUpToDate) {
        return { firstSeenAt, match: analysis.match, unreadSince: null };
      }
      if (!isOn) return { firstSeenAt, match: null, unreadSince: null };
      const noticedAt = this.unreadSince.get(id) ?? time;
      const triedAt = analysis?.triedAt ?? noticedAt;
      return {
        firstSeenAt,
        match: null,
        // The requests are stored, so a restart does not lose that time.
        unreadSince: triedAt < noticedAt ? triedAt : noticedAt,
      };
    };
  }

  /** Openings of jobs that the candidate already knows from another source. */
  private async saveRepeated(
    repeated: readonly { id: number; notifiedId: number }[],
  ): Promise<void> {
    if (repeated.length === 0) return;
    const { history, reporter, now } = this.dependencies;
    const createdAt = now();
    await history.saveOpenings(
      repeated.map(({ id }) => ({
        openingId: id,
        status: 'repeated',
        createdAt,
      })),
    );
    for (const { id, notifiedId } of repeated) {
      reporter.repeated(id, notifiedId);
    }
  }

  private async findSourceAlerts(): Promise<SourceAlert[]> {
    const { findSourceStates, history } = this.dependencies;
    return findSourceAlerts(
      await findSourceStates.execute(),
      await history.findSourceNotifications(),
    );
  }

  private async saveSent(): Promise<void> {
    if (!this.unsaved) return;
    const { history } = this.dependencies;
    const { alert, status, createdAt } = this.unsaved;
    if (alert.kind === 'source-down' || alert.kind === 'source-recovered') {
      const { kind } = alert;
      await history.saveSources(
        alert.sources.map(({ sourceId, incidentId }) => ({
          kind,
          sourceId,
          incidentId,
          status,
          createdAt,
        })),
      );
    } else {
      await history.saveOpenings(
        toldOpeningIds(alert).map((openingId) => ({
          openingId,
          status,
          createdAt,
        })),
      );
    }
    this.unsaved = null;
  }

  private postpone(reason: string, retryAfterMs?: number): void {
    const now = this.dependencies.now().getTime();
    this.retryAt = retryAfterMs ? new Date(now + retryAfterMs) : null;
    // It can last for hours, and there is a round every minute.
    if (reason !== this.lastProblem) this.dependencies.reporter.failed(reason);
    this.lastProblem = reason;
  }
}
