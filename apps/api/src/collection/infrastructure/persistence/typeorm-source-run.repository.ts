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

/** What a StoredRun has. The error stays out: nobody outside may see it. */
const STORED_COLUMNS = {
  id: true,
  startedAt: true,
  finishedAt: true,
  status: true,
  found: true,
  added: true,
  closed: true,
  isManual: true,
} as const satisfies Record<keyof StoredRun, true>;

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
      select: STORED_COLUMNS,
      where: { sourceId, ...(lastOk && { id: MoreThanOrEqual(lastOk.id) }) },
      order: { id: 'ASC' },
    });
  }

  async findAllSinceLastOk(): Promise<Map<string, StoredRun[]>> {
    const runs = await this.runs
      .createQueryBuilder('run')
      .select(
        ['sourceId', ...Object.keys(STORED_COLUMNS)].map(
          (name) => `run.${name}`,
        ),
      )
      .leftJoin(
        (query) =>
          query
            .select('ok.sourceId', 'source_id')
            .addSelect('MAX(ok.id)', 'id')
            .from(SourceRunOrmEntity, 'ok')
            .where({ status: 'ok' })
            .groupBy('ok.sourceId'),
        'last_ok',
        'last_ok.source_id = run.sourceId',
      )
      .where('last_ok.id IS NULL OR run.id >= last_ok.id')
      .orderBy('run.id')
      .getMany();
    const bySource = new Map<string, StoredRun[]>();
    for (const run of runs) {
      const earlier = bySource.get(run.sourceId);
      if (earlier) earlier.push(run);
      else bySource.set(run.sourceId, [run]);
    }
    return bySource;
  }

  async findStatusesSince(sourceId: string, since: Date): Promise<RunStatus[]> {
    const runs = await this.findRunsSince(sourceId, since);
    return runs.map(({ status }) => status);
  }

  findRunsSince(sourceId: string, since: Date): Promise<StoredRun[]> {
    return this.runs.find({
      select: STORED_COLUMNS,
      where: { sourceId, startedAt: MoreThanOrEqual(since) },
      order: { id: 'ASC' },
    });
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
