import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  MoreThan,
  Not,
  Repository,
  type SelectQueryBuilder,
} from 'typeorm';
import type {
  AnalysisFilters,
  AnalysisRepository,
  FoundAnalyses,
  RescoredAnalyses,
} from '../../application/ports/analysis-repository.port.js';
import type { Analysis } from '../../domain/analysis.js';
import type { MatchScore } from '../../domain/match-score.js';
import type {
  AnalysisVersions,
  StoredVersions,
} from '../../domain/pending-analysis.js';
import { toAnalysis, toRow } from './analysis.mapper.js';
import { AnalysisOrmEntity } from './analysis.orm-entity.js';
import { jobReadingSchema } from './job-reading.schema.js';

/** How many readings are in memory while the scores are computed again. */
const BATCH_SIZE = 500;

@Injectable()
export class TypeOrmAnalysisRepository implements AnalysisRepository {
  private readonly logger = new Logger(TypeOrmAnalysisRepository.name);

  constructor(
    @InjectRepository(AnalysisOrmEntity)
    private readonly analyses: Repository<AnalysisOrmEntity>,
  ) {}

  async save(analysis: Analysis): Promise<void> {
    await this.analyses.upsert(toRow(analysis), [
      'openingId',
      'profileVersion',
      'contentVersion',
    ]);
  }

  async find({
    openingId,
    profileVersion,
    contentVersion,
  }: AnalysisVersions): Promise<Analysis | null> {
    const entity = await this.analyses.findOneBy({
      openingId,
      profileVersion,
      contentVersion,
    });
    return entity && this.read(entity);
  }

  async findVersions(openingIds: readonly number[]): Promise<StoredVersions[]> {
    const entities = await this.analyses.find({
      select: {
        id: true,
        openingId: true,
        profileVersion: true,
        contentVersion: true,
        reading: true,
      },
      where: { openingId: In(openingIds) },
      // As in `current`.
      order: { analyzedAt: 'ASC', id: 'ASC' },
    });
    return entities.map(
      ({ openingId, profileVersion, contentVersion, reading }) => ({
        openingId,
        profileVersion,
        contentVersion,
        isReadable: jobReadingSchema.safeParse(reading).success,
      }),
    );
  }

  async findCurrent(openingId: number): Promise<Analysis | null> {
    const entity = await this.current()
      .andWhere('analysis.openingId = :openingId', { openingId })
      .getOne();
    return entity && this.read(entity);
  }

  async findCurrentOf(openingIds: readonly number[]): Promise<Analysis[]> {
    const entities = await this.currentOf(openingIds).getMany();
    return entities
      .filter(({ reading }) => jobReadingSchema.safeParse(reading).success)
      .map(toAnalysis);
  }

  async listCurrent(
    { openingIds, levels }: AnalysisFilters,
    { limit, offset }: { limit: number; offset: number },
  ): Promise<FoundAnalyses> {
    const query = this.currentOf(openingIds);
    if (levels) query.andWhere('analysis.level IN (:...levels)', { levels });

    const [entities, total] = await query
      .orderBy('analysis.score', 'DESC')
      .addOrderBy('analysis.openingId', 'DESC')
      .take(limit)
      .skip(offset)
      .getManyAndCount();
    return {
      items: entities.flatMap((entity) => this.read(entity) ?? []),
      total,
    };
  }

  async rescore(
    rulesVersion: number,
    score: (analysis: Analysis) => MatchScore,
  ): Promise<RescoredAnalyses> {
    const result = { rescored: 0, changed: 0 };
    let lastId = 0;
    for (;;) {
      const entities = await this.analyses.find({
        where: { id: MoreThan(lastId), rulesVersion: Not(rulesVersion) },
        order: { id: 'ASC' },
        take: BATCH_SIZE,
      });
      const last = entities.at(-1);
      if (!last) return result;
      lastId = last.id;

      for (const entity of entities) {
        const analysis = this.read(entity);
        if (!analysis) continue;
        const match = score(analysis);
        const { affected } = await this.analyses.update(
          // Not one that was replaced after it was read.
          { id: entity.id, rulesVersion: entity.rulesVersion },
          { score: match.score, level: match.level, rulesVersion },
        );
        if (!affected) continue;
        result.rescored++;
        if (match.score !== entity.score || match.level !== entity.level) {
          result.changed++;
        }
      }
    }
  }

  /**
   * The only place that says which analysis of an opening is the current one:
   * the latest, whatever its versions. The id decides between equal times.
   */
  private current(): SelectQueryBuilder<AnalysisOrmEntity> {
    return this.analyses.createQueryBuilder('analysis').where(
      `NOT EXISTS (
         SELECT 1 FROM job_analysis newer
         WHERE newer.opening_id = analysis.opening_id
           AND (newer.analyzed_at, newer.id) > (analysis.analyzed_at, analysis.id)
       )`,
    );
  }

  private currentOf(
    openingIds: readonly number[],
  ): SelectQueryBuilder<AnalysisOrmEntity> {
    // One array is one parameter, so any number of ids fits.
    return this.current().andWhere(
      'analysis.openingId = ANY(CAST(:openingIds AS integer[]))',
      { openingIds },
    );
  }

  /** Null when the reading does not fit, so one row does not break the rest. */
  private read(entity: AnalysisOrmEntity): Analysis | null {
    try {
      return toAnalysis(entity);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `The analysis ${entity.id} of the opening ${entity.openingId} is left out, its reading does not fit: ${reason}`,
      );
      return null;
    }
  }
}
