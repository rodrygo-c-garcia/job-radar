import { toDay } from './la-paz-time.js';

/** The topics that are worth an alert. The rest is only stored. */
export const ALERT_TOPICS = ['development', 'qa', 'data'] as const;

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

/** What a message says about a job. The texts are as published. */
export interface AlertedOpening {
  id: number;
  title: string;
  company: string;
  city: string;
  /** Days of La Paz, as DD/MM/YYYY. */
  postedOn: string;
  closesOn: string | null;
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
}

/**
 * The messages to send, in order. The openings that were already there when
 * job-radar started to watch their source are not news, so they share one.
 */
export function findOpeningAlerts({
  pending,
  firstOkRuns,
  anyNotified,
}: PendingAlerts): OpeningAlert[] {
  const together: AlertedOpening[] = [];
  const alone: OpeningAlert[] = [];
  for (const job of pending) {
    // What is new in one source is news, even if another one starts with it.
    const isNews =
      anyNotified && job.some((one) => !wasAlreadyThere(one, firstOkRuns));
    if (!isNews) {
      together.push(toAlerted(job));
    } else {
      // A chat shows the last message first, so the newest one goes last.
      alone.unshift({ kind: 'opening', openings: [toAlerted(job)] });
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

function toAlerted(job: PendingJob): AlertedOpening {
  const [opening, ...twins] = job;
  // Not every source publishes it.
  const closesAt = job.find((one) => one.closesAt)?.closesAt ?? null;
  return {
    id: opening.id,
    title: opening.title,
    company: opening.company,
    city: opening.location,
    postedOn: toDay(opening.postedAt),
    closesOn: closesAt && toDay(closesAt),
    url: opening.url,
    twins: twins.map(({ id, url }) => ({ id, url })),
  };
}
