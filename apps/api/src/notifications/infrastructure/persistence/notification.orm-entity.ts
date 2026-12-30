import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

/** Something that the candidate was told once, alone or with others. */
@Entity('notification')
@Unique('uq_notification_kind_subject', ['kind', 'subject'])
export class NotificationOrmEntity {
  @PrimaryGeneratedColumn('identity', {
    type: 'integer',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'pk_notification',
  })
  id: number;

  @Column({ type: 'text' })
  kind: 'opening' | 'source-down' | 'source-recovered';

  /**
   * What it is about, unique in its kind: the id of an opening, or a source
   * and the id of the run that started its incident, as `evaluar:bnb 12`.
   */
  @Column({ type: 'text' })
  subject: string;

  /** Only an opening can be one of the last two: saved without a message. */
  @Column({ type: 'text' })
  status: 'accepted' | 'rejected' | 'repeated' | 'left-out';

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
