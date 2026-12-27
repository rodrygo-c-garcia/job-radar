import {
  findIncident,
  type SourceIncident,
} from '../../domain/source-incident.js';
import type { JobSource } from '../ports/job-source.port.js';
import type { SourceRunRepository } from '../ports/source-run-repository.port.js';
import type { SourceSettingRepository } from '../ports/source-setting-repository.port.js';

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
 * the list, or is turned off, is left out: nobody reads it, so it would be
 * down for ever.
 */
export class FindSourceStatesUseCase {
  constructor(
    private readonly sources: readonly Pick<JobSource, 'id' | 'name'>[],
    private readonly runs: SourceRunRepository,
    private readonly settings: SourceSettingRepository,
  ) {}

  async execute(): Promise<SourceState[]> {
    const settings = await this.settings.findAll();
    const runsById = await this.runs.findAllSinceLastOk();
    const states: SourceState[] = [];
    for (const { id, name } of this.sources) {
      const setting = settings.get(id);
      if (setting?.enabled === false) continue;
      const runs = runsById.get(id) ?? [];
      const lastOk = runs.findLast(({ status }) => status === 'ok');
      states.push({
        sourceId: id,
        name,
        incident: findIncident(runs, setting?.changedAt),
        lastOk: lastOk ? { id: lastOk.id, found: lastOk.found } : null,
      });
    }
    return states;
  }
}
