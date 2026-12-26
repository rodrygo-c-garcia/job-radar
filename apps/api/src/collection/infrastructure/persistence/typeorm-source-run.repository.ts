import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import type {
  SourceRunRepository,
  StoredRun,
} from '../../application/ports/source-run-repository.port.js';
import type { RunStatus, SourceRun } from '../../domain/source-run.js';
import { toRow } from './source-run.mapper.js';
import { SourceRunOrmEntity } from './source-run.orm-entity.js';

@Injectable()
export class TypeOrmSourceRunRepository implements SourceRunRepository {
  constructor(
    @InjectRepository(SourceRunOrmEntity)
    private readonly runs: Repository<SourceRunOrmEntity>,
  ) {}

  async findRunsSinceLastOk(sourceId: string): Promise<StoredRun[]> {
    const lastOk = await this.runs.findOne({
      select: { id: true },
      where: { sourceId, status: 'ok' },
      order: { id: 'DESC' },
    });
    return this.runs.find({
      select: { id: true, startedAt: true, status: true, found: true },
      where: { sourceId, ...(lastOk && { id: MoreThanOrEqual(lastOk.id) }) },
      order: { id: 'ASC' },
    });
  }

  async findStatusesSince(sourceId: string, since: Date): Promise<RunStatus[]> {
    const runs = await this.runs.find({
      select: { id: true, status: true },
      where: { sourceId, startedAt: MoreThanOrEqual(since) },
    });
    return runs.map(({ status }) => status);
  }

  async findFirstOkStarts(): Promise<Map<string, Date>> {
    const runs = await this.runs
      .createQueryBuilder('run')
      .select(['run.id', 'run.sourceId', 'run.startedAt'])
      .distinctOn(['run.sourceId'])
      .where({ status: 'ok' })
      .orderBy('run.sourceId')
      .addOrderBy('run.id')
      .getMany();
    return new Map(
      runs.map(({ sourceId, startedAt }) => [sourceId, startedAt]),
    );
  }

  async save(run: SourceRun): Promise<void> {
    await this.runs.insert(toRow(run));
  }
}
