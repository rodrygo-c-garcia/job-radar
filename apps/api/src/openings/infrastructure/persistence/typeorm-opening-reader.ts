import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, type SelectQueryBuilder } from 'typeorm';
import type { OpeningLookup } from '../../application/ports/opening-lookup.port.js';
import {
  type FoundOpenings,
  type OpeningFilters,
  type OpeningReader,
  OPENINGS_TIME_ZONE,
  type PageRequest,
  type StoredOpening,
} from '../../application/ports/opening-reader.port.js';
import { toListedOpening, toStoredOpening } from './opening.mapper.js';
import { OpeningOrmEntity } from './opening.orm-entity.js';

@Injectable()
export class TypeOrmOpeningReader implements OpeningReader, OpeningLookup {
  constructor(
    @InjectRepository(OpeningOrmEntity)
    private readonly openings: Repository<OpeningOrmEntity>,
  ) {}

  async find(
    { status, topics, acceptedPlace, city, from, to }: OpeningFilters,
    page?: PageRequest,
  ): Promise<FoundOpenings> {
    const query = this.openings
      .createQueryBuilder('opening')
      .select(this.listedColumns());

    filterByStatus(query, status);
    if (topics) query.andWhere('opening.topic IN (:...topics)', { topics });
    if (acceptedPlace !== undefined) {
      query.andWhere('opening.acceptedPlace = :acceptedPlace', {
        acceptedPlace,
      });
    }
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

    const [rows, total] = await query
      .orderBy('opening.postedAt', 'DESC')
      .addOrderBy('opening.id', 'DESC')
      .take(page?.limit)
      .skip(page?.offset)
      .getManyAndCount();
    return { items: rows.map(toListedOpening), total };
  }

  async findById(id: number): Promise<StoredOpening | null> {
    const entity = await this.openings
      .createQueryBuilder('opening')
      // Without the cast, a number too big for the column is an error.
      .where('opening.id = CAST(:id AS bigint)', { id })
      .getOne();
    return entity && toStoredOpening(entity);
  }

  async findIds(status: OpeningFilters['status']): Promise<number[]> {
    const query = this.openings
      .createQueryBuilder('opening')
      .select('opening.id', 'id');
    filterByStatus(query, status);
    const rows = await query.getRawMany<{ id: number }>();
    return rows.map(({ id }) => id);
  }

  async findByIds(ids: readonly number[]): Promise<StoredOpening[]> {
    const entities = await this.openings.findBy({ id: In(ids) });
    return entities.map(toStoredOpening);
  }

  /** Every column except the description. */
  private listedColumns(): string[] {
    return this.openings.metadata.columns
      .map(({ propertyName }) => propertyName)
      .filter((name) => name !== 'description')
      .map((name) => `opening.${name}`);
  }
}

function filterByStatus(
  query: SelectQueryBuilder<OpeningOrmEntity>,
  status: OpeningFilters['status'],
): void {
  if (status === 'open') query.andWhere('opening.closedAt IS NULL');
  if (status === 'closed') query.andWhere('opening.closedAt IS NOT NULL');
}

/**
 * SQL for a text in lower case and without accents, as `normalizeText` does it:
 * it splits each letter from its accents (NFD) and removes the accents.
 */
function foldSql(text: string): string {
  return `lower(regexp_replace(normalize(${text}, NFD), '[\\u0300-\\u036F]', '', 'g'))`;
}
