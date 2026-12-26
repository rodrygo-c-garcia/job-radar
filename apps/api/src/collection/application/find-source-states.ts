import {
  findIncident,
  type SourceIncident,
} from '../domain/source-incident.js';
import type { JobSource } from './job-source.js';
import type { SourceRunRepository } from './source-run-repository.js';

/** How a source is now, according to its run history. */
export interface SourceState {
  sourceId: string;
  /** For people. */
  name: string;
  /** Null when the source is not down. */
  incident: SourceIncident | null;
  /** Later than an incident when its id is higher. Null when none was `ok`. */
  lastOk: { id: number; found: number } | null;
}

/**
 * The state of each source that the app collects. One that was removed from
 * the list is left out: nobody reads it, so it would be down for ever.
 */
export class FindSourceStates {
  constructor(
    private readonly sources: readonly Pick<JobSource, 'id' | 'name'>[],
    private readonly runs: SourceRunRepository,
  ) {}

  async execute(): Promise<SourceState[]> {
    const states: SourceState[] = [];
    for (const { id, name } of this.sources) {
      const runs = await this.runs.findRunsSinceLastOk(id);
      const lastOk = runs.findLast(({ status }) => status === 'ok');
      states.push({
        sourceId: id,
        name,
        incident: findIncident(runs),
        lastOk: lastOk ? { id: lastOk.id, found: lastOk.found } : null,
      });
    }
    return states;
  }
}
