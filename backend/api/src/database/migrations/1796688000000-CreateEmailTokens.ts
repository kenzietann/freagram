import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Links sent by email: password resets and address confirmations. */
export class CreateEmailTokens1796688000000 implements MigrationInterface {
  name = 'CreateEmailTokens1796688000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "email_tokens" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "purpose" character varying(20) NOT NULL,
        "email" character varying(320) NOT NULL,
        "token_hash" character(64) NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "used_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_email_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "fk_email_tokens_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_email_tokens_token_hash" ON "email_tokens" ("token_hash")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_email_tokens_user" ON "email_tokens" ("user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "email_tokens"`);
  }
}
