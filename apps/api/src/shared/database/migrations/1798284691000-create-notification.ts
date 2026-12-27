import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotification1798284691000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // The unique rule also serves the search by kind.
    await queryRunner.query(`
      CREATE TABLE notification (
        id integer GENERATED ALWAYS AS IDENTITY,
        kind text NOT NULL,
        subject text NOT NULL,
        status text NOT NULL,
        created_at timestamptz NOT NULL,
        CONSTRAINT pk_notification PRIMARY KEY (id),
        CONSTRAINT uq_notification_kind_subject UNIQUE (kind, subject)
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE notification');
  }
}
