import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { DiscardedTitleRepository } from '../../application/ports/discarded-title-repository.port.js';
import { DiscardedTitleOrmEntity } from './discarded-title.orm-entity.js';

@Injectable()
export class TypeOrmDiscardedTitleRepository implements DiscardedTitleRepository {
  constructor(
    @InjectRepository(DiscardedTitleOrmEntity)
    private readonly titles: Repository<DiscardedTitleOrmEntity>,
  ) {}

  async save(
    sourceId: string,
    urls: readonly string[],
    now: Date,
  ): Promise<void> {
    if (urls.length === 0) return;
    await this.titles
      .createQueryBuilder()
      .insert()
      .values(urls.map((url) => ({ sourceId, url, firstSeenAt: now })))
      // The ones already stored keep their first date.
      .orIgnore()
      .execute();
  }
}
