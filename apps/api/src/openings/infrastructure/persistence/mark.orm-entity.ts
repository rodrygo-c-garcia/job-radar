import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { MarkStatus } from '../../domain/opening-mark.js';

@Entity('opening_mark')
export class MarkOrmEntity {
  /** The app never deletes an opening, so a mark is never left without one. */
  @PrimaryColumn({
    name: 'opening_id',
    type: 'integer',
    primaryKeyConstraintName: 'pk_opening_mark',
  })
  openingId: number;

  @Column({ type: 'text' })
  status: MarkStatus;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ name: 'changed_at', type: 'timestamptz' })
  changedAt: Date;
}
