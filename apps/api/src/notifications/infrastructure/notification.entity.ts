import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

/** Something that the candidate was told once, alone or in a summary. */
@Entity('notification')
@Unique('uq_notification_kind_subject', ['kind', 'subject'])
export class NotificationEntity {
  @PrimaryGeneratedColumn('identity', {
    type: 'integer',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'pk_notification',
  })
  id: number;

  @Column({ type: 'text' })
  kind: 'opening';

  /** What it is about, unique in its kind: the id of an opening. */
  @Column({ type: 'text' })
  subject: string;

  @Column({ type: 'text' })
  status: 'accepted' | 'rejected';

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
