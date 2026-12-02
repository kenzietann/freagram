import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * API keys get a scope of their own for sharing: inviting people and making
 * share links shows a diagram to others, which `diagrams:write` alone no
 * longer allows.
 */
export class AddShareScope1796860800000 implements MigrationInterface {
  name = 'AddShareScope1796860800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "api_keys"
        DROP CONSTRAINT "ck_api_keys_scopes",
        ADD CONSTRAINT "ck_api_keys_scopes" CHECK (
          cardinality("scopes") > 0
          AND "scopes" <@ ARRAY['diagrams:read', 'diagrams:write', 'diagrams:share']::text[]
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "api_keys"
         SET "scopes" = array_remove("scopes", 'diagrams:share')
    `);
    await queryRunner.query(`
      DELETE FROM "api_keys" WHERE cardinality("scopes") = 0
    `);
    await queryRunner.query(`
      ALTER TABLE "api_keys"
        DROP CONSTRAINT "ck_api_keys_scopes",
        ADD CONSTRAINT "ck_api_keys_scopes" CHECK (
          cardinality("scopes") > 0
          AND "scopes" <@ ARRAY['diagrams:read', 'diagrams:write']::text[]
        )
    `);
  }
}
