import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFoldersAndDiagrams1796169600000
  implements MigrationInterface
{
  name = 'CreateFoldersAndDiagrams1796169600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Trigram matching powers "search by title and content". pg_trgm ships
    // with PostgreSQL and is a trusted extension (no superuser needed).
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);

    await queryRunner.query(`
      CREATE TABLE "folders" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "owner_id" uuid NOT NULL,
        "parent_id" uuid,
        "name" character varying(120) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_folders" PRIMARY KEY ("id"),
        CONSTRAINT "fk_folders_owner" FOREIGN KEY ("owner_id")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_folders_parent" FOREIGN KEY ("parent_id")
          REFERENCES "folders"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_folders_owner" ON "folders" ("owner_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_folders_parent" ON "folders" ("parent_id")`,
    );
    // Sibling folders may not share a name (ignoring case). NULL parents are
    // folded to a sentinel so top-level folders are covered too.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_folders_sibling_name" ON "folders" (
        "owner_id",
        COALESCE("parent_id", '00000000-0000-0000-0000-000000000000'::uuid),
        lower("name")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "diagrams" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "owner_id" uuid NOT NULL,
        "folder_id" uuid,
        "title" character varying(200) NOT NULL,
        "code" text NOT NULL,
        "kind" character varying(32) NOT NULL,
        "theme" character varying(32) NOT NULL DEFAULT 'default',
        "layout" character varying(8) NOT NULL DEFAULT 'elk',
        "is_favorite" boolean NOT NULL DEFAULT false,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "pk_diagrams" PRIMARY KEY ("id"),
        CONSTRAINT "ck_diagrams_layout" CHECK ("layout" IN ('dagre', 'elk')),
        CONSTRAINT "ck_diagrams_code_size" CHECK (octet_length("code") <= 1048576),
        CONSTRAINT "fk_diagrams_owner" FOREIGN KEY ("owner_id")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_diagrams_folder" FOREIGN KEY ("folder_id")
          REFERENCES "folders"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_diagrams_owner_updated" ON "diagrams" ("owner_id", "updated_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_diagrams_folder" ON "diagrams" ("folder_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_diagrams_deleted_at" ON "diagrams" ("deleted_at") WHERE "deleted_at" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_diagrams_title_trgm" ON "diagrams" USING gin ("title" gin_trgm_ops)`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_diagrams_code_trgm" ON "diagrams" USING gin ("code" gin_trgm_ops)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "diagrams"`);
    await queryRunner.query(`DROP TABLE "folders"`);
    // pg_trgm is left installed: other objects may depend on it.
  }
}
