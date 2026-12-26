/** What the candidate decided about a source. */
export interface SourceSetting {
  enabled: boolean;
  /** When it was turned on or off for the last time. */
  changedAt: Date;
}

export const SOURCE_SETTING_REPOSITORY = Symbol('SOURCE_SETTING_REPOSITORY');

export interface SourceSettingRepository {
  /** By source id. One that was never turned off is on and is left out. */
  findAll(): Promise<Map<string, SourceSetting>>;

  /** Changes nothing, nor its time, when the source already is like that. */
  save(sourceId: string, setting: SourceSetting): Promise<void>;
}
