import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOpeningMark1798308000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE opening_mark (
        opening_id integer NOT NULL,
        status text NOT NULL,
        reason text,
        changed_at timestamptz NOT NULL,
        CONSTRAINT pk_opening_mark PRIMARY KEY (opening_id)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE opening_mark');
  }
}
