import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateJobOpening1798281537000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // The unique rule also serves the search by source_id.
    await queryRunner.query(`
      CREATE TABLE job_opening (
        id integer GENERATED ALWAYS AS IDENTITY,
        source_id text NOT NULL,
        external_id text NOT NULL,
        title text NOT NULL,
        company text NOT NULL,
        location text NOT NULL,
        country text NOT NULL,
        remote boolean NOT NULL,
        description text NOT NULL,
        posted_at timestamptz NOT NULL,
        closes_at timestamptz,
        url text NOT NULL,
        topic text NOT NULL,
        accepted_place boolean NOT NULL,
        first_seen_at timestamptz NOT NULL,
        closed_at timestamptz,
        CONSTRAINT pk_job_opening PRIMARY KEY (id),
        CONSTRAINT uq_job_opening_source_id_external_id
          UNIQUE (source_id, external_id)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE job_opening');
  }
}
