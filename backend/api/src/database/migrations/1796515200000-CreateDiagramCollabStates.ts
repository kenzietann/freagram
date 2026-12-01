import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDiagramCollabStates1796515200000
  implements MigrationInterface
{
  name = 'CreateDiagramCollabStates1796515200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "diagram_collab_states" (
        "diagram_id" uuid NOT NULL,
        "state" bytea NOT NULL,
        "epoch" integer NOT NULL DEFAULT '1',
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_diagram_collab_states" PRIMARY KEY ("diagram_id"),
        CONSTRAINT "fk_diagram_collab_states_diagram" FOREIGN KEY ("diagram_id")
          REFERENCES "diagrams"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "diagram_collab_states"`);
  }
}
