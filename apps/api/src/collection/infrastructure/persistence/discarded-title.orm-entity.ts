import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('discarded_title')
export class DiscardedTitleOrmEntity {
  @PrimaryColumn({
    name: 'source_id',
    type: 'text',
    primaryKeyConstraintName: 'pk_discarded_title',
  })
  sourceId: string;

  @PrimaryColumn({
    type: 'text',
    primaryKeyConstraintName: 'pk_discarded_title',
  })
  url: string;

  @Column({ name: 'first_seen_at', type: 'timestamptz' })
  firstSeenAt: Date;
}
