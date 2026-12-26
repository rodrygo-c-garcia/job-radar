import type {
  SourceSetting,
  SourceSettingRepository,
} from '../../src/collection/application/ports/source-setting-repository.port.js';

/** Stands for the settings of the sources in the unit tests of `collection`. */
export class InMemorySourceSettings implements SourceSettingRepository {
  private readonly settings = new Map<string, SourceSetting>();

  findAll(): Promise<Map<string, SourceSetting>> {
    return Promise.resolve(new Map(this.settings));
  }

  save(sourceId: string, setting: SourceSetting): Promise<void> {
    const enabled = this.settings.get(sourceId)?.enabled ?? true;
    if (enabled !== setting.enabled) this.settings.set(sourceId, setting);
    return Promise.resolve();
  }
}
