import type {
  DiagramKind,
  DiagramLayout,
  DiagramTheme,
} from '@freagram/shared';
import {
  Check,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Folder } from './folder.entity';
import { User } from './user.entity';

@Entity('diagrams')
@Index('ix_diagrams_owner_updated', ['ownerId', 'updatedAt'])
// Trigram indexes that make "search by title and content" (ILIKE '%…%')
// fast. GIN + gin_trgm_ops cannot be expressed in TypeORM decorators, so the
// migration creates them and they are only declared here.
@Index('ix_diagrams_title_trgm', { synchronize: false })
@Index('ix_diagrams_code_trgm', { synchronize: false })
@Check('ck_diagrams_layout', `"layout" IN ('dagre', 'elk')`)
// Anti-abuse limit, enforced by the database as the last line of defence.
@Check('ck_diagrams_code_size', `octet_length("code") <= 1048576`)
export class Diagram {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'owner_id',
    foreignKeyConstraintName: 'fk_diagrams_owner',
  })
  owner?: User;

  @Column({ type: 'uuid' })
  ownerId!: string;

  /** A diagram whose folder is deleted falls back to the top level. */
  @ManyToOne(() => Folder, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'folder_id',
    foreignKeyConstraintName: 'fk_diagrams_folder',
  })
  folder?: Folder | null;

  @Index('ix_diagrams_folder')
  @Column({ type: 'uuid', nullable: true })
  folderId!: string | null;

  @Column({ type: 'varchar', length: 200 })
  title!: string;

  /** The Mermaid source. Never logged. */
  @Column({ type: 'text' })
  code!: string;

  /** Diagram family, derived from `code` on every write. */
  @Column({ type: 'varchar', length: 32 })
  kind!: DiagramKind;

  @Column({ type: 'varchar', length: 32, default: 'default' })
  theme!: DiagramTheme;

  @Column({ type: 'varchar', length: 8, default: 'elk' })
  layout!: DiagramLayout;

  @Column({ type: 'boolean', default: false })
  isFavorite!: boolean;

  /**
   * Optimistic-concurrency counter: incremented every time `code` changes.
   * Writers must say which version they started from.
   */
  @Column({ type: 'integer', default: 1 })
  version!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /**
   * When the title or the source last changed. Maintained explicitly so that
   * starring or moving a diagram does not reorder "recently edited".
   */
  @Column({ type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;

  /** Set while the diagram is in the trash (restorable for 30 days). */
  @Index('ix_diagrams_deleted_at', { where: '"deleted_at" IS NOT NULL' })
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt!: Date | null;
}
