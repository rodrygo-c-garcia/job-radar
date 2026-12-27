import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAnalysisAttempt1798304400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE analysis_attempt (
        id integer GENERATED ALWAYS AS IDENTITY,
        opening_id integer NOT NULL,
        profile_version text NOT NULL,
        content_version text NOT NULL,
        model text NOT NULL,
        result text NOT NULL,
        input_tokens integer,
        output_tokens integer,
        thought_tokens integer,
        attempted_at timestamptz NOT NULL,
        CONSTRAINT pk_analysis_attempt PRIMARY KEY (id)
      )
    `);
    // Serves the search of what was already tried with an opening.
    await queryRunner.query(`
      CREATE INDEX ix_analysis_attempt_opening_id_profile_version
        ON analysis_attempt (opening_id, profile_version)
    `);
    // Serves the count of the requests of a day.
    await queryRunner.query(`
      CREATE INDEX ix_analysis_attempt_attempted_at
        ON analysis_attempt (attempted_at)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE analysis_attempt');
  }
}
