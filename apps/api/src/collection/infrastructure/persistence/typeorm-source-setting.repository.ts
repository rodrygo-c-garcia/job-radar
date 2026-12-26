import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  SourceSetting,
  SourceSettingRepository,
} from '../../application/ports/source-setting-repository.port.js';
import { SourceSettingOrmEntity } from './source-setting.orm-entity.js';

@Injectable()
export class TypeOrmSourceSettingRepository implements SourceSettingRepository {
  constructor(
    @InjectRepository(SourceSettingOrmEntity)
    private readonly settings: Repository<SourceSettingOrmEntity>,
  ) {}

  async findAll(): Promise<Map<string, SourceSetting>> {
    const settings = await this.settings.find();
    return new Map(settings.map((setting) => [setting.sourceId, setting]));
  }

  async save(
    sourceId: string,
    { enabled, changedAt }: SourceSetting,
  ): Promise<void> {
    if (enabled) {
      // Without a row it is already on.
      await this.settings.update(
        { sourceId, enabled: false },
        { enabled, changedAt },
      );
      return;
    }
    await this.settings
      .createQueryBuilder('setting')
      .insert()
      .values({ sourceId, enabled, changedAt })
      .orUpdate(['enabled', 'changed_at'], ['source_id'], {
        overwriteCondition: { where: 'setting.enabled' },
      })
      .execute();
  }
}
