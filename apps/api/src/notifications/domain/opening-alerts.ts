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

/** What a message says about an opening. The texts are as published. */
export interface AlertedOpening {
  id: number;
  title: string;
  company: string;
  city: string;
  /** Days of La Paz, as DD/MM/YYYY. */
  postedOn: string;
  closesOn: string | null;
  url: string;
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
  pending: readonly PendingOpening[];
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
  for (const opening of pending) {
    if (!anyNotified || wasAlreadyThere(opening, firstOkRuns)) {
      together.push(toAlerted(opening));
    } else {
      // A chat shows the last message first, so the newest one goes last.
      alone.unshift({ kind: 'opening', openings: [toAlerted(opening)] });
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

function toAlerted(opening: PendingOpening): AlertedOpening {
  return {
    id: opening.id,
    title: opening.title,
    company: opening.company,
    city: opening.location,
    postedOn: toDay(opening.postedAt),
    closesOn: opening.closesAt && toDay(opening.closesAt),
    url: opening.url,
  };
}
