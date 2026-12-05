import type { MigrationInterface, QueryRunner } from 'typeorm';

const SHARED = ['collaborators', 'diagram_invitations', 'share_links'] as const;

/**
 * Comments on diagrams, and a role for the people who may leave them:
 * "commenter", between viewer and editor. (Its name is longer than the
 * eight characters a role had room for.)
 */
export class CreateComments1797120000000 implements MigrationInterface {
  name = 'CreateComments1797120000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of SHARED) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
          ALTER COLUMN "role" TYPE character varying(16),
          DROP CONSTRAINT "ck_${table}_role",
          ADD CONSTRAINT "ck_${table}_role" CHECK ("role" IN ('viewer', 'commenter', 'editor'))
      `);
    }

    await queryRunner.query(`
      CREATE TABLE "diagram_comments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "diagram_id" uuid NOT NULL,
        "thread_id" uuid,
        "author_user_id" uuid,
        "body" text NOT NULL,
        "anchor_type" character varying(16),
        "anchor_id" character varying(200),
        "anchor_label" character varying(200),
        "resolved_at" TIMESTAMP WITH TIME ZONE,
        "resolved_by_user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "edited_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "pk_diagram_comments" PRIMARY KEY ("id"),
        CONSTRAINT "ck_diagram_comments_anchor_type"
          CHECK ("anchor_type" IN ('node', 'edge', 'group', 'participant', 'message', 'note')),
        CONSTRAINT "fk_diagram_comments_diagram" FOREIGN KEY ("diagram_id")
          REFERENCES "diagrams"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_diagram_comments_thread" FOREIGN KEY ("thread_id")
          REFERENCES "diagram_comments"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_diagram_comments_author" FOREIGN KEY ("author_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
        CONSTRAINT "fk_diagram_comments_resolved_by" FOREIGN KEY ("resolved_by_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_diagram_comments_diagram" ON "diagram_comments" ("diagram_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_diagram_comments_thread" ON "diagram_comments" ("thread_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "diagram_comments"`);
    for (const table of SHARED) {
      // A commenter can look; that is what is left of the role.
      await queryRunner.query(
        `UPDATE "${table}" SET "role" = 'viewer' WHERE "role" = 'commenter'`,
      );
      await queryRunner.query(`
        ALTER TABLE "${table}"
          DROP CONSTRAINT "ck_${table}_role",
          ADD CONSTRAINT "ck_${table}_role" CHECK ("role" IN ('viewer', 'editor')),
          ALTER COLUMN "role" TYPE character varying(8)
      `);
    }
  }
}
