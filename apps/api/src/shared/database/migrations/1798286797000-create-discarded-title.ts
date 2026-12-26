import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDiscardedTitle1798286797000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE discarded_title (
        source_id text NOT NULL,
        url text NOT NULL,
        first_seen_at timestamptz NOT NULL,
        CONSTRAINT pk_discarded_title PRIMARY KEY (source_id, url)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE discarded_title');
  }
}
