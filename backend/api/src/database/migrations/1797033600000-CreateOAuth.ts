import type { MigrationInterface, QueryRunner } from 'typeorm';

const SCOPES_CHECK = `cardinality("scopes") > 0 AND "scopes" <@ ARRAY['diagrams:read', 'diagrams:write', 'diagrams:share']::text[]`;

/**
 * Freagram as an OAuth authorization server for its MCP server: the apps
 * that connect, the grants people give them, and the codes and tokens.
 */
export class CreateOAuth1797033600000 implements MigrationInterface {
  name = 'CreateOAuth1797033600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "oauth_clients" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "client_id" character varying(2048) NOT NULL,
        "registration" character varying(20) NOT NULL,
        "client_secret_hash" character(64),
        "token_endpoint_auth_method" character varying(32) NOT NULL,
        "client_name" character varying(100) NOT NULL,
        "client_uri" character varying(2048),
        "redirect_uris" text array NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "metadata_fetched_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "pk_oauth_clients" PRIMARY KEY ("id"),
        CONSTRAINT "ck_oauth_clients_registration"
          CHECK ("registration" IN ('dynamic', 'metadata_document')),
        CONSTRAINT "ck_oauth_clients_auth_method"
          CHECK ("token_endpoint_auth_method" IN ('none', 'client_secret_post', 'client_secret_basic'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_oauth_clients_client_id" ON "oauth_clients" ("client_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "oauth_grants" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "oauth_client_id" uuid NOT NULL,
        "scopes" text array NOT NULL,
        "resource" character varying(2048) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "last_used_at" TIMESTAMP WITH TIME ZONE,
        "revoked_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "pk_oauth_grants" PRIMARY KEY ("id"),
        CONSTRAINT "ck_oauth_grants_scopes" CHECK (${SCOPES_CHECK}),
        CONSTRAINT "fk_oauth_grants_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_oauth_grants_client" FOREIGN KEY ("oauth_client_id")
          REFERENCES "oauth_clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_oauth_grants_user" ON "oauth_grants" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_oauth_grants_client" ON "oauth_grants" ("oauth_client_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "oauth_tokens" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "grant_id" uuid NOT NULL,
        "kind" character varying(10) NOT NULL,
        "token_hash" character(64) NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "rotated_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_oauth_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "ck_oauth_tokens_kind" CHECK ("kind" IN ('access', 'refresh')),
        CONSTRAINT "fk_oauth_tokens_grant" FOREIGN KEY ("grant_id")
          REFERENCES "oauth_grants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_oauth_tokens_grant" ON "oauth_tokens" ("grant_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_oauth_tokens_token_hash" ON "oauth_tokens" ("token_hash")`,
    );

    await queryRunner.query(`
      CREATE TABLE "oauth_codes" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "code_hash" character(64) NOT NULL,
        "user_id" uuid NOT NULL,
        "oauth_client_id" uuid NOT NULL,
        "redirect_uri" character varying(2048) NOT NULL,
        "scopes" text array NOT NULL,
        "code_challenge" character varying(128) NOT NULL,
        "resource" character varying(2048) NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_oauth_codes" PRIMARY KEY ("id"),
        CONSTRAINT "ck_oauth_codes_scopes" CHECK (${SCOPES_CHECK}),
        CONSTRAINT "fk_oauth_codes_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "fk_oauth_codes_client" FOREIGN KEY ("oauth_client_id")
          REFERENCES "oauth_clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_oauth_codes_code_hash" ON "oauth_codes" ("code_hash")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_oauth_codes_user" ON "oauth_codes" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_oauth_codes_client" ON "oauth_codes" ("oauth_client_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "oauth_codes"`);
    await queryRunner.query(`DROP TABLE "oauth_tokens"`);
    await queryRunner.query(`DROP TABLE "oauth_grants"`);
    await queryRunner.query(`DROP TABLE "oauth_clients"`);
  }
}
