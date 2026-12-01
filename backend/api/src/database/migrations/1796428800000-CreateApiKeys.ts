import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateApiKeys1796428800000 implements MigrationInterface {
  name = 'CreateApiKeys1796428800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "api_keys" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "name" character varying(100) NOT NULL,
        "prefix" character varying(16) NOT NULL,
        "key_hash" character(64) NOT NULL,
        "scopes" text array NOT NULL,
        "last_used_at" TIMESTAMP WITH TIME ZONE,
        "revoked_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_api_keys" PRIMARY KEY ("id"),
        CONSTRAINT "ck_api_keys_scopes" CHECK (
          cardinality("scopes") > 0
          AND "scopes" <@ ARRAY['diagrams:read', 'diagrams:write']::text[]
        ),
        CONSTRAINT "fk_api_keys_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_api_keys_user" ON "api_keys" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_api_keys_prefix" ON "api_keys" ("prefix")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "api_keys"`);
  }
}
