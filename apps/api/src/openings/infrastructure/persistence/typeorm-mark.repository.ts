import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  MarkRepository,
  StoredMark,
} from '../../application/ports/mark-repository.port.js';
import { MarkOrmEntity } from './mark.orm-entity.js';

@Injectable()
export class TypeOrmMarkRepository implements MarkRepository {
  constructor(
    @InjectRepository(MarkOrmEntity)
    private readonly marks: Repository<MarkOrmEntity>,
  ) {}

  find(openingIds: readonly number[]): Promise<StoredMark[]> {
    // One array is one parameter, so any number of ids fits.
    return this.marks
      .createQueryBuilder('mark')
      .where('mark.openingId = ANY(CAST(:openingIds AS integer[]))', {
        openingIds,
      })
      .getMany();
  }

  async save(marks: readonly StoredMark[]): Promise<void> {
    await this.marks.upsert(inOrder(marks), ['openingId']);
  }

  async saveNewer(marks: readonly StoredMark[]): Promise<void> {
    await this.marks
      .createQueryBuilder('mark')
      .insert()
      .values(inOrder(marks))
      .orUpdate(['status', 'reason', 'changed_at'], ['opening_id'], {
        overwriteCondition: {
          where: 'mark.changed_at < EXCLUDED.changed_at',
        },
      })
      .execute();
  }
}

/** Always the same order, so two writes never wait for each other forever. */
function inOrder(marks: readonly StoredMark[]): StoredMark[] {
  return marks.toSorted((one, other) => one.openingId - other.openingId);
}
