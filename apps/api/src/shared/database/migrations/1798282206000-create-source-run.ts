import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSourceRun1798282206000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE source_run (
        id integer GENERATED ALWAYS AS IDENTITY,
        source_id text NOT NULL,
        started_at timestamptz NOT NULL,
        finished_at timestamptz NOT NULL,
        status text NOT NULL,
        found integer NOT NULL,
        added integer NOT NULL,
        updated integer NOT NULL,
        closed integer NOT NULL,
        reopened integer NOT NULL,
        error text,
        CONSTRAINT pk_source_run PRIMARY KEY (id)
      )
    `);
    // Serves the search of the latest runs of a source.
    await queryRunner.query(
      'CREATE INDEX ix_source_run_source_id_id ON source_run (source_id, id)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE source_run');
  }
}
