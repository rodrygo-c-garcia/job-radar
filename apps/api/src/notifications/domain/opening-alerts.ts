import { type AnalyzedOpening, decideAlert } from './alert-decision.js';
import {
  type AlertedMatch,
  type AlertLevel,
  type JobMatch,
  toAlertedMatch,
} from './job-match.js';
import {
  type ClosingDay,
  type PostedDay,
  toClosingDay,
  toPostedDay,
} from './la-paz-time.js';
import { toNormalCase } from './normal-case.js';
import type { AlertTopic } from './summary-groups.js';
import {
  type AbroadPlace,
  abroadInWords,
  placeInWords,
} from './workplace-words.js';

/** The topics that are worth an alert. The rest, such as QA, is only stored. */
export const ALERT_TOPICS = [
  'development',
  'data',
] as const satisfies readonly AlertTopic[];

/** An opening that nobody was told about yet. */
export interface PendingOpening extends AnalyzedOpening {
  id: number;
  sourceId: string;
  title: string;
  company: string;
  /** City or place, as published. */
  location: string;
  /** Null for a job of Bolivia. */
  abroad: AbroadPlace | null;
  /** Null when the source does not say it. */
  postedAt: Date | null;
  closesAt: Date | null;
  url: string;
  topic: AlertTopic;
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
  /** With the mode of work when the analysis knows it: "Cochabamba, Híbrido". */
  city: string;
  topic: AlertTopic;
  /** The oldest known date of its postings. Null when none says it. */
  posted: PostedDay | null;
  closes: ClosingDay | null;
  url: string;
  twins: OpeningTwin[];
  /** Null when it goes out without a score. */
  match: AlertedMatch | null;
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
  /** When the first message about openings was sent. Null without any. */
  firstNotifiedAt: Date | null;
  /** The days of the messages are relative to it. */
  now: Date;
}

/** The openings that are not of a first read. No source has this id. */
const REST = '';

/**
 * The messages to send now, in order. The openings that were already there when
 * job-radar started to watch their source, or before its first message of all,
 * are not news, so they share one. The ones of a first read go out when none of
 * their source waits for its score, or they would arrive in pieces, and the rest
 * when none of the rest does. Each source has its own wait, because the one of a
 * first read can be long.
 */
export function findOpeningAlerts({
  pending,
  firstOkRuns,
  firstNotifiedAt,
  now,
}: PendingAlerts): OpeningAlert[] {
  const together: { alerted: AlertedOpening; parts: string[] }[] = [];
  const alone: OpeningAlert[] = [];
  const waitingParts = new Set<string>();
  for (const job of pending) {
    const closes = closingDayOf(job, now);
    // The next read of its source will close it.
    if (closes && closes.daysLeft < 0) continue;
    // What is new in one source is news, even if another one starts with it.
    const added = job.filter((one) => !wasAlreadyThere(one, firstOkRuns));
    const isFirstRead = added.length === 0;
    const isNews = added.some(
      ({ firstSeenAt }) => firstNotifiedAt && firstSeenAt >= firstNotifiedAt,
    );
    const decision = decideAlert(job, now, { isFirstRead });
    // Of a first read, its sources.
    const parts = isFirstRead ? job.map(({ sourceId }) => sourceId) : [REST];
    if (decision.kind === 'silent') continue;
    if (decision.kind === 'wait') {
      if (!isNews) for (const part of parts) waitingParts.add(part);
      continue;
    }
    const alerted = toAlerted(job, decision.match, now);
    if (!isNews) {
      together.push({ alerted, parts });
    } else {
      // A chat shows the last message first, so the newest one goes last.
      alone.unshift({ kind: 'opening', openings: [alerted] });
    }
  }
  const openings = together
    .filter(({ parts }) => parts.some((part) => !waitingParts.has(part)))
    .map(({ alerted }) => alerted);
  if (openings.length === 0) return alone;
  return [{ kind: 'summary', openings }, ...alone];
}

/** A source without an `ok` run saved has nothing new either. */
function wasAlreadyThere(
  { sourceId, firstSeenAt }: PendingOpening,
  firstOkRuns: ReadonlyMap<string, Date>,
): boolean {
  const firstOk = firstOkRuns.get(sourceId);
  return !firstOk || firstSeenAt.getTime() <= firstOk.getTime();
}

/** Every opening of these jobs, with the twins. */
export function openingIdsOf(openings: readonly AlertedOpening[]): number[] {
  return openings.flatMap(({ id, twins }) => [
    id,
    ...twins.map((twin) => twin.id),
  ]);
}

function closingDayOf(job: PendingJob, now: Date): ClosingDay | null {
  // Not every source publishes it.
  const closesAt = job.find((one) => one.closesAt)?.closesAt;
  return closesAt ? toClosingDay(closesAt, now) : null;
}

/** A job is not newer when another source publishes it later. */
function postedDayOf(job: PendingJob, now: Date): PostedDay | null {
  const times = job.flatMap(({ postedAt }) => postedAt?.getTime() ?? []);
  return times.length > 0
    ? toPostedDay(new Date(Math.min(...times)), now)
    : null;
}

function toAlerted(
  job: PendingJob,
  match: (JobMatch & { level: AlertLevel }) | null,
  now: Date,
): AlertedOpening {
  const [opening, ...twins] = job;
  const { abroad } = opening;
  const city = toNormalCase(opening.location);
  const workplace = match?.workplace ?? null;
  return {
    id: opening.id,
    title: toNormalCase(opening.title),
    company: opening.company,
    city: abroad
      ? abroadInWords(
          { ...abroad, place: toNormalCase(abroad.place) },
          workplace,
        )
      : placeInWords(city, workplace),
    topic: opening.topic,
    posted: postedDayOf(job, now),
    closes: closingDayOf(job, now),
    url: opening.url,
    twins: twins.map(({ id, url }) => ({ id, url })),
    match: match && toAlertedMatch(match, city),
  };
}
