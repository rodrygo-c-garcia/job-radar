import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { RunStatus } from '../../domain/source-run.js';

@Entity('source_run')
@Index('ix_source_run_source_id_id', ['sourceId', 'id'])
export class SourceRunOrmEntity {
  /** Also the order of the runs. */
  @PrimaryGeneratedColumn('identity', {
    type: 'integer',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'pk_source_run',
  })
  id: number;

  @Column({ name: 'source_id', type: 'text' })
  sourceId: string;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'finished_at', type: 'timestamptz' })
  finishedAt: Date;

  @Column({ type: 'text' })
  status: RunStatus;

  @Column({ type: 'integer' })
  found: number;

  @Column({ type: 'integer' })
  added: number;

  @Column({ type: 'integer' })
  updated: number;

  @Column({ type: 'integer' })
  closed: number;

  @Column({ type: 'integer' })
  reopened: number;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ name: 'is_manual', type: 'boolean', default: false })
  isManual: boolean;
}
