import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSourceRunIsManual1798311600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Every run stored until now is of the schedule.
    await queryRunner.query(
      'ALTER TABLE source_run ADD COLUMN is_manual boolean NOT NULL DEFAULT false',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE source_run DROP COLUMN is_manual');
  }
}
