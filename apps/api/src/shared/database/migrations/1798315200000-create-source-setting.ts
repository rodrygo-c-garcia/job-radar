import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSourceSetting1798315200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // A source without a row is on.
    await queryRunner.query(`
      CREATE TABLE source_setting (
        source_id text NOT NULL,
        enabled boolean NOT NULL,
        changed_at timestamptz NOT NULL,
        CONSTRAINT pk_source_setting PRIMARY KEY (source_id)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE source_setting');
  }
}
