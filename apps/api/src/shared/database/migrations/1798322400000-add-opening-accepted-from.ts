import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOpeningAcceptedFrom1798322400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // No source stored until now says it, so every row stays without it.
    await queryRunner.query(
      'ALTER TABLE job_opening ADD COLUMN accepted_from text[]',
    );
  }

  /** The rest of the row does not change, so only what it said is lost. */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE job_opening DROP COLUMN accepted_from',
    );
  }
}
