import type { MigrationInterface, QueryRunner } from 'typeorm';

/** When each account agreed to the privacy policy, and to which one. */
export class AddPrivacyConsent1796774400000 implements MigrationInterface {
  name = 'AddPrivacyConsent1796774400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN "privacy_accepted_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN "privacy_version" character varying(20)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN "privacy_version",
        DROP COLUMN "privacy_accepted_at"
    `);
  }
}
