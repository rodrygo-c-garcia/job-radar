import type { JobSource } from '../ports/job-source.port.js';
import type { SourceSettingRepository } from '../ports/source-setting-repository.port.js';

/** Turns a source on or off. A read of it that is running goes on. */
export class SwitchSourceUseCase {
  constructor(
    private readonly sources: readonly Pick<JobSource, 'id'>[],
    private readonly settings: SourceSettingRepository,
    private readonly now: () => Date,
  ) {}

  /** Whether the app knows the source. */
  async execute(sourceId: string, enabled: boolean): Promise<boolean> {
    if (!this.sources.some(({ id }) => id === sourceId)) return false;
    await this.settings.save(sourceId, { enabled, changedAt: this.now() });
    return true;
  }
}
