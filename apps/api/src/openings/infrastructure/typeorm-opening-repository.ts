import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { OpeningRepository } from '../application/opening-repository.js';
import type { OpeningChanges } from '../domain/opening-changes.js';
import type { Opening } from '../domain/opening.js';
import { OpeningEntity } from './opening.entity.js';
import { toOpening, toRow } from './opening.mapper.js';

/** PostgreSQL accepts 65,535 values in a statement, and a row has 15. */
const BATCH_SIZE = 1_000;

@Injectable()
export class TypeOrmOpeningRepository implements OpeningRepository {
  constructor(
    @InjectRepository(OpeningEntity)
    private readonly openings: Repository<OpeningEntity>,
  ) {}

  async findBySource(sourceId: string): Promise<Opening[]> {
    return (await this.openings.findBy({ sourceId })).map(toOpening);
  }

  async save(changes: OpeningChanges): Promise<void> {
    const { added, updated, closed, reopened } = changes;
    await this.openings.manager.transaction(async (manager) => {
      const openings = manager.getRepository(OpeningEntity);
      const existing = [...updated, ...closed, ...reopened];
      for (const rows of batches(existing.map(toRow))) {
        await openings.upsert(rows, ['sourceId', 'externalId']);
      }
      // A plain insert: an opening that is already stored must fail here.
      for (const rows of batches(added.map(toRow))) {
        await openings.insert(rows);
      }
    });
  }
}

function* batches<T>(rows: T[]): Generator<T[]> {
  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    yield rows.slice(start, start + BATCH_SIZE);
  }
}
