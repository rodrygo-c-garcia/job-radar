import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateJobAnalysis1798297405000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE job_analysis (
        id integer GENERATED ALWAYS AS IDENTITY,
        opening_id integer NOT NULL,
        profile_version text NOT NULL,
        content_version text NOT NULL,
        model text NOT NULL,
        years_of_experience double precision NOT NULL,
        reading jsonb NOT NULL,
        score integer NOT NULL,
        level text NOT NULL,
        rules_version integer NOT NULL,
        analyzed_at timestamptz NOT NULL,
        CONSTRAINT pk_job_analysis PRIMARY KEY (id),
        CONSTRAINT uq_job_analysis_opening_id_profile_version_content_version
          UNIQUE (opening_id, profile_version, content_version)
      )
    `);
    // Serves the search of the latest analysis of an opening.
    await queryRunner.query(`
      CREATE INDEX ix_job_analysis_opening_id_analyzed_at_id
        ON job_analysis (opening_id, analyzed_at, id)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE job_analysis');
  }
}
