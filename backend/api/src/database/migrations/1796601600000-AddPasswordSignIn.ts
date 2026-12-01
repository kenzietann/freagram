import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sign-in with a username or email and a password, next to Google and GitHub.
 *
 * `email_verified` says whether a provider has vouched for the address.
 * Everybody who exists now signed in through a provider, so they all have.
 */
export class AddPasswordSignIn1796601600000 implements MigrationInterface {
  name = 'AddPasswordSignIn1796601600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN "username" character varying(30),
        ADD COLUMN "password_hash" text,
        ADD COLUMN "email_verified" boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_username" ON "users" ("username")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "uq_users_username"`);
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN "email_verified",
        DROP COLUMN "password_hash",
        DROP COLUMN "username"
    `);
  }
}
