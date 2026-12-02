import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A key that may change or share diagrams sees them in every answer, so it
 * holds `diagrams:read` too: keys made before this get it, to say what they
 * could already do.
 */
export class ReadWithWrite1796947200000 implements MigrationInterface {
  name = 'ReadWithWrite1796947200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "api_keys"
         SET "scopes" = array_append("scopes", 'diagrams:read')
       WHERE NOT ('diagrams:read' = ANY ("scopes"))
    `);
  }

  public async down(): Promise<void> {
    // Which keys were write-only before is not kept: nothing to undo.
  }
}
