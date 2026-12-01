import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDiagramVersions1796256000000 implements MigrationInterface {
  name = 'CreateDiagramVersions1796256000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "diagram_versions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "diagram_id" uuid NOT NULL,
        "version" integer NOT NULL,
        "title" character varying(200) NOT NULL,
        "code" text NOT NULL,
        "reason" character varying(16) NOT NULL,
        "via" character varying(8) NOT NULL DEFAULT 'web',
        "created_by_user_id" uuid,
        "author_key" character varying(64) NOT NULL,
        "author_label" character varying(260) NOT NULL,
        "sealed" boolean NOT NULL DEFAULT false,
        "last_write_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_diagram_versions" PRIMARY KEY ("id"),
        CONSTRAINT "fk_diagram_versions_diagram" FOREIGN KEY ("diagram_id")
          REFERENCES "diagrams"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_diagram_versions_user" FOREIGN KEY ("created_by_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_diagram_versions_diagram_created" ON "diagram_versions" ("diagram_id", "created_at")`,
    );

    // Diagrams that already exist start their history with what they
    // contain today, attributed to their owner.
    await queryRunner.query(`
      INSERT INTO "diagram_versions" (
        "diagram_id", "version", "title", "code", "reason", "via",
        "created_by_user_id", "author_key", "author_label", "sealed",
        "last_write_at", "created_at"
      )
      SELECT d."id", d."version", d."title", d."code", 'create', 'web',
             d."owner_id", 'user:' || d."owner_id", u."name", true,
             d."updated_at", d."updated_at"
        FROM "diagrams" d
        JOIN "users" u ON u."id" = d."owner_id"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "diagram_versions"`);
  }
}
