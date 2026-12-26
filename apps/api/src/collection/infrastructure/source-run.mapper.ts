import type { SourceRun } from '../domain/source-run.js';
import type { SourceRunEntity } from './source-run.entity.js';

/** A row to write. The database gives the id. */
export type SourceRunRow = Omit<SourceRunEntity, 'id'>;

export function toRow(run: SourceRun): SourceRunRow {
  return {
    sourceId: run.sourceId,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    status: run.status,
    found: run.found,
    added: run.added,
    updated: run.updated,
    closed: run.closed,
    reopened: run.reopened,
    error: run.error,
  };
}
