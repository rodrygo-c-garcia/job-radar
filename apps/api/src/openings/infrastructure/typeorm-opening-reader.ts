import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  type FoundOpenings,
  type OpeningFilters,
  type OpeningReader,
  OPENINGS_TIME_ZONE,
  type PageRequest,
  type StoredOpening,
} from '../application/opening-reader.js';
import { OpeningEntity } from './opening.entity.js';
import { toStoredOpening } from './opening.mapper.js';

@Injectable()
export class TypeOrmOpeningReader implements OpeningReader {
  constructor(
    @InjectRepository(OpeningEntity)
    private readonly openings: Repository<OpeningEntity>,
  ) {}

  async find(
    { status, topics, city, from, to }: OpeningFilters,
    { limit, offset }: PageRequest,
  ): Promise<FoundOpenings> {
    const query = this.openings.createQueryBuilder('opening');

    if (status === 'open') query.andWhere('opening.closedAt IS NULL');
    if (status === 'closed') query.andWhere('opening.closedAt IS NOT NULL');
    if (topics) query.andWhere('opening.topic IN (:...topics)', { topics });
    if (city) {
      // Not LIKE, which gives a meaning to % and _.
      query.andWhere(
        `strpos(${foldSql('opening.location')}, ${foldSql(':city')}) > 0`,
        { city },
      );
    }
    if (from) {
      query.andWhere(
        'opening.postedAt >= CAST(:from AS timestamp) AT TIME ZONE :zone',
        { from, zone: OPENINGS_TIME_ZONE },
      );
    }
    if (to) {
      // Before the next day starts, so the whole day is included.
      query.andWhere(
        `opening.postedAt <
         (CAST(:to AS timestamp) + INTERVAL '1 day') AT TIME ZONE :zone`,
        { to, zone: OPENINGS_TIME_ZONE },
      );
    }

    const [entities, total] = await query
      .orderBy('opening.postedAt', 'DESC')
      .addOrderBy('opening.id', 'DESC')
      .take(limit)
      .skip(offset)
      .getManyAndCount();
    return { items: entities.map(toStoredOpening), total };
  }

  async findById(id: number): Promise<StoredOpening | null> {
    const entity = await this.openings
      .createQueryBuilder('opening')
      // Without the cast, a number too big for the column is an error.
      .where('opening.id = CAST(:id AS bigint)', { id })
      .getOne();
    return entity && toStoredOpening(entity);
  }
}

/**
 * SQL for a text in lower case and without accents, as `normalizeText` does it:
 * it splits each letter from its accents (NFD) and removes the accents.
 */
function foldSql(text: string): string {
  return `lower(regexp_replace(normalize(${text}, NFD), '[\\u0300-\\u036F]', '', 'g'))`;
}
