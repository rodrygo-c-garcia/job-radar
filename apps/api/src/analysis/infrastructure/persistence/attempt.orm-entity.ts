import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { AttemptResult } from '../../domain/attempt-rules.js';

@Entity('analysis_attempt')
@Index('ix_analysis_attempt_opening_id_profile_version', [
  'openingId',
  'profileVersion',
])
@Index('ix_analysis_attempt_attempted_at', ['attemptedAt'])
export class AttemptOrmEntity {
  @PrimaryGeneratedColumn('identity', {
    type: 'integer',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'pk_analysis_attempt',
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

  @Column({ type: 'text' })
  result: AttemptResult;

  /** The three are null when the AI did not tell them. */
  @Column({ name: 'input_tokens', type: 'integer', nullable: true })
  inputTokens: number | null;

  @Column({ name: 'output_tokens', type: 'integer', nullable: true })
  outputTokens: number | null;

  @Column({ name: 'thought_tokens', type: 'integer', nullable: true })
  thoughtTokens: number | null;

  @Column({ name: 'attempted_at', type: 'timestamptz' })
  attemptedAt: Date;
}
