import type { SourceStatus } from '../application/use-cases/list-sources.use-case.js';
import type { RunStatus } from '../domain/source-run.js';

/** The last read of a source. Its technical error is only in the log. */
export interface LastRunResponse {
  status: RunStatus;
  startedAt: string;
  finishedAt: string;
  found: number;
  added: number;
  closed: number;
}

/** Times are ISO 8601, in UTC. */
export interface SourceResponse {
  id: string;
  name: string;
  /** Only when its jobs are not in `https://<name>`. */
  url?: string;
  /** ISO 3166-1 alpha-2 code. Null for a site of several countries. */
  country: string | null;
  enabled: boolean;
  lastRun: LastRunResponse | null;
  failingSince: string | null;
  isRunning: boolean;
  nextRunAt: string | null;
}

export function toSource(source: SourceStatus): SourceResponse {
  const { id, name, url, country, enabled, lastRun, isRunning } = source;
  return {
    id,
    name,
    url,
    country,
    enabled,
    lastRun: lastRun && {
      status: lastRun.status,
      startedAt: lastRun.startedAt.toISOString(),
      finishedAt: lastRun.finishedAt.toISOString(),
      found: lastRun.found,
      added: lastRun.added,
      closed: lastRun.closed,
    },
    failingSince: source.failingSince?.toISOString() ?? null,
    isRunning,
    nextRunAt: source.nextRunAt?.toISOString() ?? null,
  };
}
