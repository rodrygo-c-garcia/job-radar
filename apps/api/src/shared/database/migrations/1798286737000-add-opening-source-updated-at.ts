import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOpeningSourceUpdatedAt1798286737000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE job_opening ADD COLUMN source_updated_at timestamptz',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE job_opening DROP COLUMN source_updated_at',
    );
  }
}
