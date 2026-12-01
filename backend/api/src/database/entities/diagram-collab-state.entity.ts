import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Diagram } from './diagram.entity';

/**
 * The live-editing state of a diagram: its Yjs document, as one binary
 * update.
 *
 * `diagrams.code` stays the source of truth for what a diagram contains.
 * This row remembers *how the text came to be* (which keystroke by whom),
 * which is what lets somebody who edited while disconnected merge their
 * changes back in — also after the server has restarted. It is always written
 * together with the code it corresponds to.
 */
@Entity('diagram_collab_states')
export class DiagramCollabState {
  @PrimaryColumn({ type: 'uuid' })
  diagramId!: string;

  @ManyToOne(() => Diagram, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'diagram_id',
    foreignKeyConstraintName: 'fk_diagram_collab_states_diagram',
  })
  diagram?: Diagram;

  /** `Y.encodeStateAsUpdate(doc)`. Contains diagram text: never logged. */
  @Column({ type: 'bytea' })
  state!: Buffer;

  /**
   * Increased whenever the document is rebuilt from the plain text instead
   * of loaded from `state`. A browser still holding the previous document
   * must then start over rather than merge.
   */
  @Column({ type: 'integer', default: 1 })
  epoch!: number;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
