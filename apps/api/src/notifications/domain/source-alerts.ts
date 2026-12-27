import { toDayAndTime } from './la-paz-time.js';

/** How a source is now. */
export interface WatchedSource {
  sourceId: string;
  name: string;
  /** Null when the source is not down. Its id is the same while it lasts. */
  incident: {
    id: number;
    startedAt: Date;
    problem: 'failed' | 'empty';
  } | null;
  /** Later than an incident when its id is higher. */
  lastOk: { id: number; found: number } | null;
}

/** An incident that already had a message of this kind. */
export interface NotifiedIncident {
  kind: 'source-down' | 'source-recovered';
  sourceId: string;
  incidentId: number;
  /** The candidate never saw a rejected one. */
  status: 'accepted' | 'rejected';
}

export interface DownSource {
  sourceId: string;
  incidentId: number;
  name: string;
  /** In La Paz, as DD/MM/YYYY HH:MM. */
  since: string;
  /** It fails, or it suddenly shows no openings. */
  problem: 'failed' | 'empty';
}

export interface RecoveredSource {
  sourceId: string;
  incidentId: number;
  name: string;
  /** False when it has none, which can be how a sudden zero ends. */
  hasOpenings: boolean;
}

/** The content of one message, with every source that has the same news. */
export type SourceAlert =
  | { kind: 'source-down'; sources: DownSource[] }
  | { kind: 'source-recovered'; sources: RecoveredSource[] };

/**
 * The messages to send, in order: the warnings go last, because a chat shows
 * the last message first and they tell what is wrong now.
 */
export function findSourceAlerts(
  sources: readonly WatchedSource[],
  notified: readonly NotifiedIncident[],
): SourceAlert[] {
  const down: DownSource[] = [];
  const recovered: RecoveredSource[] = [];
  for (const source of sources) {
    const { sourceId, name, incident, lastOk } = source;
    const before = notified.filter((one) => one.sourceId === sourceId);
    if (incident) {
      // An older recovery that was never told is no longer true.
      if (!has(before, 'source-down', incident.id)) {
        down.push({
          sourceId,
          incidentId: incident.id,
          name,
          since: toDayAndTime(incident.startedAt),
          problem: incident.problem,
        });
      }
      continue;
    }
    const warned = lastWarned(before);
    if (warned === null || !lastOk || lastOk.id < warned) continue;
    if (has(before, 'source-recovered', warned)) continue;
    recovered.push({
      sourceId,
      incidentId: warned,
      name,
      hasOpenings: lastOk.found > 0,
    });
  }

  const alerts: SourceAlert[] = [];
  if (recovered.length > 0) {
    alerts.push({ kind: 'source-recovered', sources: recovered });
  }
  if (down.length > 0) alerts.push({ kind: 'source-down', sources: down });
  return alerts;
}

function has(
  notified: readonly NotifiedIncident[],
  kind: NotifiedIncident['kind'],
  incidentId: number,
): boolean {
  return notified.some(
    (one) => one.kind === kind && one.incidentId === incidentId,
  );
}

/** The latest incident of a source that the candidate knows about. */
function lastWarned(notified: readonly NotifiedIncident[]): number | null {
  const ids = notified
    .filter(
      ({ kind, status }) => kind === 'source-down' && status === 'accepted',
    )
    .map(({ incidentId }) => incidentId);
  return ids.length > 0 ? Math.max(...ids) : null;
}
