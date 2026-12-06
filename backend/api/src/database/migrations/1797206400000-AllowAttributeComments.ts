import type { MigrationInterface, QueryRunner } from 'typeorm';

const BEFORE = `'node', 'edge', 'group', 'participant', 'message', 'note'`;

/** Comments on the attributes of an ER diagram's entities, too. */
export class AllowAttributeComments1797206400000 implements MigrationInterface {
  name = 'AllowAttributeComments1797206400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "diagram_comments"
        DROP CONSTRAINT "ck_diagram_comments_anchor_type",
        ADD CONSTRAINT "ck_diagram_comments_anchor_type"
          CHECK ("anchor_type" IN (${BEFORE}, 'attribute'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Such a thread is about the whole diagram from then on.
    await queryRunner.query(`
      UPDATE "diagram_comments"
        SET "anchor_type" = NULL, "anchor_id" = NULL
        WHERE "anchor_type" = 'attribute'
    `);
    await queryRunner.query(`
      ALTER TABLE "diagram_comments"
        DROP CONSTRAINT "ck_diagram_comments_anchor_type",
        ADD CONSTRAINT "ck_diagram_comments_anchor_type"
          CHECK ("anchor_type" IN (${BEFORE}))
    `);
  }
}
