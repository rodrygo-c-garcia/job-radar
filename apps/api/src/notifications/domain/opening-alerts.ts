import { type ClosingDay, toClosingDay, toShortDay } from './la-paz-time.js';
import { toNormalCase } from './normal-case.js';
import type { AlertTopic } from './summary-groups.js';

/** The topics that are worth an alert. The rest, such as QA, is only stored. */
export const ALERT_TOPICS = [
  'development',
  'data',
] as const satisfies readonly AlertTopic[];

/** An opening that nobody was told about yet. */
export interface PendingOpening {
  id: number;
  sourceId: string;
  title: string;
  company: string;
  /** City or place, as published. */
  location: string;
  postedAt: Date;
  closesAt: Date | null;
  url: string;
  topic: AlertTopic;
  firstSeenAt: Date;
}

/**
 * The openings of one job, one for each source that publishes it. The message
 * is about the first one, and has the links of all.
 */
export type PendingJob = readonly [PendingOpening, ...PendingOpening[]];

/** Another source of the same job. */
export interface OpeningTwin {
  id: number;
  url: string;
}

/** What a message says about a job. */
export interface AlertedOpening {
  id: number;
  /** This and the city are in normal case. The company is as published. */
  title: string;
  company: string;
  city: string;
  topic: AlertTopic;
  /** In La Paz, as `toShortDay` writes it. */
  postedOn: string;
  closes: ClosingDay | null;
  url: string;
  twins: OpeningTwin[];
}

/**
 * The content of one message.
 * - `summary`: openings that go together, newest posting first.
 * - `opening`: one that appeared after its source was already watched.
 */
export type OpeningAlert =
  | { kind: 'summary'; openings: AlertedOpening[] }
  | { kind: 'opening'; openings: [AlertedOpening] };

export interface PendingAlerts {
  /** Newest posting first. */
  pending: readonly PendingJob[];
  /** When the first `ok` run of each source started, by source id. */
  firstOkRuns: ReadonlyMap<string, Date>;
  /** Whether any opening was ever notified. */
  anyNotified: boolean;
  /** The days of the messages are relative to it. */
  now: Date;
}

/**
 * The messages to send, in order. The openings that were already there when
 * job-radar started to watch their source are not news, so they share one.
 */
export function findOpeningAlerts({
  pending,
  firstOkRuns,
  anyNotified,
  now,
}: PendingAlerts): OpeningAlert[] {
  const together: AlertedOpening[] = [];
  const alone: OpeningAlert[] = [];
  for (const job of pending) {
    const alerted = toAlerted(job, now);
    // The next read of its source will close it.
    if (alerted.closes && alerted.closes.daysLeft < 0) continue;
    // What is new in one source is news, even if another one starts with it.
    const isNews =
      anyNotified && job.some((one) => !wasAlreadyThere(one, firstOkRuns));
    if (!isNews) {
      together.push(alerted);
    } else {
      // A chat shows the last message first, so the newest one goes last.
      alone.unshift({ kind: 'opening', openings: [alerted] });
    }
  }
  if (together.length === 0) return alone;
  return [{ kind: 'summary', openings: together }, ...alone];
}

/** A source without an `ok` run saved has nothing new either. */
function wasAlreadyThere(
  { sourceId, firstSeenAt }: PendingOpening,
  firstOkRuns: ReadonlyMap<string, Date>,
): boolean {
  const firstOk = firstOkRuns.get(sourceId);
  return !firstOk || firstSeenAt.getTime() <= firstOk.getTime();
}

/** Every opening that a message tells, with the twins. */
export function toldOpeningIds({ openings }: OpeningAlert): number[] {
  return openings.flatMap(({ id, twins }) => [
    id,
    ...twins.map((twin) => twin.id),
  ]);
}

function toAlerted(job: PendingJob, now: Date): AlertedOpening {
  const [opening, ...twins] = job;
  // Not every source publishes it.
  const closesAt = job.find((one) => one.closesAt)?.closesAt ?? null;
  return {
    id: opening.id,
    title: toNormalCase(opening.title),
    company: opening.company,
    city: toNormalCase(opening.location),
    topic: opening.topic,
    postedOn: toShortDay(opening.postedAt, now),
    closes: closesAt && toClosingDay(closesAt, now),
    url: opening.url,
    twins: twins.map(({ id, url }) => ({ id, url })),
  };
}
