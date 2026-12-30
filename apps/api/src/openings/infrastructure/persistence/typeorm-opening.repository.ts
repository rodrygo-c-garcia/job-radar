import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type EntityManager, IsNull, Repository } from 'typeorm';
import type { OpeningRepository } from '../../application/ports/opening-repository.port.js';
import type { OpeningChanges } from '../../domain/opening-changes.js';
import type { Opening } from '../../domain/opening.js';
import { toOpening, toRow } from './opening.mapper.js';
import { OpeningOrmEntity } from './opening.orm-entity.js';

/** PostgreSQL accepts 65,535 values in a statement, and a row has 18. */
const BATCH_SIZE = 1_000;

@Injectable()
export class TypeOrmOpeningRepository implements OpeningRepository {
  constructor(
    @InjectRepository(OpeningOrmEntity)
    private readonly openings: Repository<OpeningOrmEntity>,
  ) {}

  update(
    sourceId: string,
    findChanges: (stored: Opening[]) => OpeningChanges,
  ): Promise<OpeningChanges> {
    // Each statement must see what was committed before it: with a stricter
    // level, the read after the lock could still return old data.
    return this.openings.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        await lockSource(manager, sourceId);
        const openings = manager.getRepository(OpeningOrmEntity);
        const stored = await findBySource(openings, sourceId);
        const changes = findChanges(stored);
        await saveChanges(openings, changes);
        return changes;
      },
    );
  }

  findBySource(sourceId: string): Promise<Opening[]> {
    return findBySource(this.openings, sourceId);
  }

  countOpen(sourceId: string): Promise<number> {
    return this.openings.countBy({ sourceId, closedAt: IsNull() });
  }
}

async function findBySource(
  openings: Repository<OpeningOrmEntity>,
  sourceId: string,
): Promise<Opening[]> {
  return (await openings.findBy({ sourceId })).map(toOpening);
}

/** Waits for its turn. PostgreSQL frees the lock when the transaction ends. */
async function lockSource(
  manager: EntityManager,
  sourceId: string,
): Promise<void> {
  // The key is a number shared by the whole database, hence the prefix.
  await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
    `job_opening:${sourceId}`,
  ]);
}

async function saveChanges(
  openings: Repository<OpeningOrmEntity>,
  { added, updated, closed, reopened }: OpeningChanges,
): Promise<void> {
  const existing = [...updated, ...closed, ...reopened];
  for (const rows of batches(existing.map(toRow))) {
    await openings.upsert(rows, ['sourceId', 'externalId']);
  }
  // A plain insert: an opening that is already stored must fail here.
  for (const rows of batches(added.map(toRow))) {
    await openings.insert(rows);
  }
}

function* batches<T>(rows: T[]): Generator<T[]> {
  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    yield rows.slice(start, start + BATCH_SIZE);
  }
}
