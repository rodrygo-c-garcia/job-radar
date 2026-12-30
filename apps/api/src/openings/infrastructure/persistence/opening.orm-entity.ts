import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';
import type { OpeningTopic } from '../../domain/opening-topic.js';

@Entity('job_opening')
@Unique('uq_job_opening_source_id_external_id', ['sourceId', 'externalId'])
export class OpeningOrmEntity {
  @PrimaryGeneratedColumn('identity', {
    type: 'integer',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'pk_job_opening',
  })
  id: number;

  @Column({ name: 'source_id', type: 'text' })
  sourceId: string;

  @Column({ name: 'external_id', type: 'text' })
  externalId: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text' })
  company: string;

  @Column({ type: 'text' })
  location: string;

  @Column({ type: 'text' })
  country: string;

  /** Null when the source does not say it. */
  @Column({ name: 'accepted_from', type: 'text', array: true, nullable: true })
  acceptedFrom: string[] | null;

  @Column({ type: 'boolean' })
  remote: boolean;

  @Column({ type: 'text' })
  description: string;

  /** To order and filter. Without `hasPostedAt` it is when it was found. */
  @Column({ name: 'posted_at', type: 'timestamptz' })
  postedAt: Date;

  /** Whether `postedAt` is the publication date that the source gives. */
  @Column({ name: 'has_posted_at', type: 'boolean', default: false })
  hasPostedAt: boolean;

  @Column({ name: 'closes_at', type: 'timestamptz', nullable: true })
  closesAt: Date | null;

  @Column({ type: 'text' })
  url: string;

  @Column({ name: 'source_updated_at', type: 'timestamptz', nullable: true })
  sourceUpdatedAt: Date | null;

  @Column({ type: 'text' })
  topic: OpeningTopic;

  @Column({ name: 'accepted_place', type: 'boolean' })
  acceptedPlace: boolean;

  @Column({ name: 'first_seen_at', type: 'timestamptz' })
  firstSeenAt: Date;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}
