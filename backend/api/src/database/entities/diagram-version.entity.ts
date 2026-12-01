import type { VersionReason, VersionVia } from '@freagram/shared';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Diagram } from './diagram.entity';
import { User } from './user.entity';

/**
 * A point in a diagram's history: the complete source as it was, who wrote
 * it and how.
 *
 * Rows are not written on every autosave. Consecutive saves by the same
 * author in one burst of editing update the newest row in place; a pause, a
 * different author or an explicit save starts a new row (see
 * VersionsService.record).
 */
@Entity('diagram_versions')
@Index('ix_diagram_versions_diagram_created', ['diagramId', 'createdAt'])
export class DiagramVersion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Diagram, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'diagram_id',
    foreignKeyConstraintName: 'fk_diagram_versions_diagram',
  })
  diagram?: Diagram;

  @Column({ type: 'uuid' })
  diagramId!: string;

  /** The diagram's version counter when this state was current. */
  @Column({ type: 'integer' })
  version!: number;

  @Column({ type: 'varchar', length: 200 })
  title!: string;

  /** The Mermaid source. Never logged. */
  @Column({ type: 'text' })
  code!: string;

  @Column({ type: 'varchar', length: 16 })
  reason!: VersionReason;

  @Column({ type: 'varchar', length: 8, default: 'web' })
  via!: VersionVia;

  /** The person who wrote it; kept as null when their account is deleted. */
  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'created_by_user_id',
    foreignKeyConstraintName: 'fk_diagram_versions_user',
  })
  createdByUser?: User | null;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId!: string | null;

  /**
   * Identity used to tell one author's burst from another's:
   * `user:<id>` or `apiKey:<id>`.
   */
  @Column({ type: 'varchar', length: 64 })
  authorKey!: string;

  /**
   * The author as shown in the history — "Ada Lovelace" or "ci-bot (API)" —
   * frozen at write time so it survives renames and deletions.
   */
  @Column({ type: 'varchar', length: 260 })
  authorLabel!: string;

  /** Closed for coalescing: the next save starts a new version. */
  @Column({ type: 'boolean', default: false })
  sealed!: boolean;

  /** Last time this row was (re)written. */
  @Column({ type: 'timestamptz', default: () => 'now()' })
  lastWriteAt!: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
