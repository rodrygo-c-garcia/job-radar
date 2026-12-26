import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import type { SourceRunRepository } from '../application/source-run-repository.js';
import type { RunStatus, SourceRun } from '../domain/source-run.js';
import { SourceRunEntity } from './source-run.entity.js';
import { toRow } from './source-run.mapper.js';

@Injectable()
export class TypeOrmSourceRunRepository implements SourceRunRepository {
  constructor(
    @InjectRepository(SourceRunEntity)
    private readonly runs: Repository<SourceRunEntity>,
  ) {}

  async findStatusesSinceLastOk(sourceId: string): Promise<RunStatus[]> {
    const lastOk = await this.runs.findOne({
      select: { id: true },
      where: { sourceId, status: 'ok' },
      order: { id: 'DESC' },
    });
    const runs = await this.runs.find({
      select: { id: true, status: true },
      where: { sourceId, ...(lastOk && { id: MoreThanOrEqual(lastOk.id) }) },
      order: { id: 'ASC' },
    });
    return runs.map(({ status }) => status);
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
