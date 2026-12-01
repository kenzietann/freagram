import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sharing: collaborators invited by email, invitations waiting for a first
 * sign-in, share links, and the people who joined through a link.
 */
export class CreateSharing1796342400000 implements MigrationInterface {
  name = 'CreateSharing1796342400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "collaborators" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "diagram_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "email" character varying(320) NOT NULL,
        "role" character varying(8) NOT NULL,
        "invited_by_user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_collaborators" PRIMARY KEY ("id"),
        CONSTRAINT "uq_collaborators_diagram_user" UNIQUE ("diagram_id", "user_id"),
        CONSTRAINT "ck_collaborators_role" CHECK ("role" IN ('viewer', 'editor')),
        CONSTRAINT "fk_collaborators_diagram" FOREIGN KEY ("diagram_id")
          REFERENCES "diagrams"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_collaborators_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_collaborators_invited_by" FOREIGN KEY ("invited_by_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_collaborators_user" ON "collaborators" ("user_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "diagram_invitations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "diagram_id" uuid NOT NULL,
        "email" character varying(320) NOT NULL,
        "role" character varying(8) NOT NULL,
        "invited_by_user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_diagram_invitations" PRIMARY KEY ("id"),
        CONSTRAINT "uq_diagram_invitations_diagram_email" UNIQUE ("diagram_id", "email"),
        CONSTRAINT "ck_diagram_invitations_role" CHECK ("role" IN ('viewer', 'editor')),
        CONSTRAINT "fk_diagram_invitations_diagram" FOREIGN KEY ("diagram_id")
          REFERENCES "diagrams"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_diagram_invitations_invited_by" FOREIGN KEY ("invited_by_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_diagram_invitations_email" ON "diagram_invitations" ("email")`,
    );

    await queryRunner.query(`
      CREATE TABLE "share_links" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "diagram_id" uuid NOT NULL,
        "token" character varying(64) NOT NULL,
        "role" character varying(8) NOT NULL,
        "created_by_user_id" uuid,
        "expires_at" TIMESTAMP WITH TIME ZONE,
        "revoked_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_share_links" PRIMARY KEY ("id"),
        CONSTRAINT "ck_share_links_role" CHECK ("role" IN ('viewer', 'editor')),
        CONSTRAINT "fk_share_links_diagram" FOREIGN KEY ("diagram_id")
          REFERENCES "diagrams"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_share_links_created_by" FOREIGN KEY ("created_by_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_share_links_diagram" ON "share_links" ("diagram_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_share_links_token" ON "share_links" ("token")`,
    );

    await queryRunner.query(`
      CREATE TABLE "share_link_members" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "share_link_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_share_link_members" PRIMARY KEY ("id"),
        CONSTRAINT "uq_share_link_members_link_user" UNIQUE ("share_link_id", "user_id"),
        CONSTRAINT "fk_share_link_members_link" FOREIGN KEY ("share_link_id")
          REFERENCES "share_links"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_share_link_members_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_share_link_members_user" ON "share_link_members" ("user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "share_link_members"`);
    await queryRunner.query(`DROP TABLE "share_links"`);
    await queryRunner.query(`DROP TABLE "diagram_invitations"`);
    await queryRunner.query(`DROP TABLE "collaborators"`);
  }
}
