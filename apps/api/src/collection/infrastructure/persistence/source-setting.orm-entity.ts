import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('source_setting')
export class SourceSettingOrmEntity {
  @PrimaryColumn({
    name: 'source_id',
    type: 'text',
    primaryKeyConstraintName: 'pk_source_setting',
  })
  sourceId: string;

  @Column({ type: 'boolean' })
  enabled: boolean;

  @Column({ name: 'changed_at', type: 'timestamptz' })
  changedAt: Date;
}
