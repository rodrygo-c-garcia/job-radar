import type { CollectSourcesUseCase } from '../../../collection/application/use-cases/collect-sources.use-case.js';
import type { FindFirstOkRunsUseCase } from '../../../collection/application/use-cases/find-first-ok-runs.use-case.js';
import type { FindSourceStatesUseCase } from '../../../collection/application/use-cases/find-source-states.use-case.js';
import { groupSameJobs } from '../../../openings/application/same-job.js';
import type { ListOpeningsUseCase } from '../../../openings/application/use-cases/list-openings.use-case.js';
import type { Alert } from '../../domain/alert.js';
import {
  ALERT_TOPICS,
  findOpeningAlerts,
  type OpeningAlert,
  type PendingJob,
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

export interface SendAlertsDependencies {
  listOpenings: Pick<ListOpeningsUseCase, 'execute'>;
  findFirstOkRuns: Pick<FindFirstOkRunsUseCase, 'execute'>;
  findSourceStates: Pick<FindSourceStatesUseCase, 'execute'>;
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

    let isFirst = true;
    for await (const alert of this.findAlerts()) {
      if (!isFirst) await pause(PAUSE_MS);
      isFirst = false;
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
    }
  }

  /** The sources are checked when the openings are sent, as they are then. */
  private async *findAlerts(): AsyncGenerator<Alert> {
    yield* await this.findOpeningAlerts();
    yield* await this.findSourceAlerts();
  }

  private async findOpeningAlerts(): Promise<OpeningAlert[]> {
    const { listOpenings, findFirstOkRuns, history, now } = this.dependencies;
    const { items } = await listOpenings.execute({
      status: 'open',
      topics: ALERT_TOPICS,
      acceptedPlace: true,
    });
    const notified = await history.findNotifiedOpenings();
    const pending = items.filter(({ id }) => !notified.has(id));
    if (pending.length === 0) return [];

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
    // It only has pending openings, and the search gave those of ALERT_TOPICS.
    const isPending = (job: Job): job is Job & PendingJob => !isNotified(job);
    await this.saveRepeated(
      jobs
        .filter(isNotified)
        .flatMap(([first, ...twins]) =>
          twins
            .filter(({ id }) => !notified.has(id))
            .map(({ id }) => ({ id, notifiedId: first.id })),
        ),
    );
    return findOpeningAlerts({
      pending: jobs.filter(isPending),
      firstOkRuns: await findFirstOkRuns.execute(),
      anyNotified: notified.size > 0,
      now: now(),
    });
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
