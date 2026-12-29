import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOpeningHasPostedAt1798318800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE job_opening ADD COLUMN has_posted_at boolean NOT NULL DEFAULT false',
    );
    // Until now, without a date of the source, the time of the read was stored
    // as if it were one. Only the dates that are surely of the source count:
    // - evaluar.com, Workable, Trabajito and Datec always give it.
    // - Freshteam gives it in the page of a job, which also has the text.
    // - Contably and Indatta give a day, stored as its first moment in Bolivia.
    //   The time of a read has its milliseconds.
    // AssureSoft and Salamanca never gave one. In Greenhouse it can be the one
    // of the last change, and its next read says which ones are good.
    await queryRunner.query(`
      UPDATE job_opening SET has_posted_at = true
      WHERE source_id LIKE 'evaluar:%'
        OR source_id LIKE 'workable:%'
        OR source_id IN ('trabajito', 'datec')
        OR (source_id LIKE 'freshteam:%' AND description <> '')
        OR (source_id IN ('contably', 'indatta')
          AND CAST(posted_at AT TIME ZONE 'America/La_Paz' AS time) = '00:00')
    `);
  }

  /** `posted_at` still has a date in every row, as before. */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE job_opening DROP COLUMN has_posted_at',
    );
  }
}
