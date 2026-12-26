import { Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';
import type { MatchLevel } from '../../domain/match-score.js';

@Entity('job_analysis')
@Unique('uq_job_analysis_opening_id_profile_version_content_version', [
  'openingId',
  'profileVersion',
  'contentVersion',
])
@Index('ix_job_analysis_opening_id_analyzed_at_id', [
  'openingId',
  'analyzedAt',
  'id',
])
export class AnalysisOrmEntity {
  @PrimaryGeneratedColumn('identity', {
    type: 'integer',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'pk_job_analysis',
  })
  id: number;

  /** Without a foreign key: the table of the openings is of another module. */
  @Column({ name: 'opening_id', type: 'integer' })
  openingId: number;

  @Column({ name: 'profile_version', type: 'text' })
  profileVersion: string;

  @Column({ name: 'content_version', type: 'text' })
  contentVersion: string;

  @Column({ type: 'text' })
  model: string;

  @Column({ name: 'years_of_experience', type: 'double precision' })
  yearsOfExperience: number;

  /** A `JobReading`, but nothing proves it until it is validated. */
  @Column({ type: 'jsonb' })
  reading: object;

  @Column({ type: 'integer' })
  score: number;

  @Column({ type: 'text' })
  level: MatchLevel;

  @Column({ name: 'rules_version', type: 'integer' })
  rulesVersion: number;

  @Column({ name: 'analyzed_at', type: 'timestamptz' })
  analyzedAt: Date;
}
