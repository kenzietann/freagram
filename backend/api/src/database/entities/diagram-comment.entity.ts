import type { CommentAnchorType } from '@freagram/shared';
import {
  Check,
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
 * A comment on a diagram. A comment with no `threadId` starts a thread; the
 * replies to it point at it. Only a thread's first comment says where it is
 * (`anchor…`) and whether the thread is resolved.
 *
 * The anchor names a part of the drawing by the id Mermaid uses for it, and
 * remembers its text, so that a part whose id changed can still be found by
 * what it says. A thread without an anchor is about the whole diagram.
 */
@Entity('diagram_comments')
@Check(
  'ck_diagram_comments_anchor_type',
  `"anchor_type" IN ('node', 'edge', 'group', 'participant', 'message', 'note', 'attribute')`,
)
export class DiagramComment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Diagram, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'diagram_id',
    foreignKeyConstraintName: 'fk_diagram_comments_diagram',
  })
  diagram?: Diagram;

  @Index('ix_diagram_comments_diagram')
  @Column({ type: 'uuid' })
  diagramId!: string;

  @ManyToOne(() => DiagramComment, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({
    name: 'thread_id',
    foreignKeyConstraintName: 'fk_diagram_comments_thread',
  })
  thread?: DiagramComment | null;

  /** The comment that starts the thread; null for that comment itself. */
  @Index('ix_diagram_comments_thread')
  @Column({ type: 'uuid', nullable: true })
  threadId!: string | null;

  /** Null once the author's account is gone: the comment stays. */
  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'author_user_id',
    foreignKeyConstraintName: 'fk_diagram_comments_author',
  })
  author?: User | null;

  @Column({ type: 'uuid', nullable: true })
  authorUserId!: string | null;

  @Column({ type: 'text' })
  body!: string;

  @Column({ type: 'varchar', length: 16, nullable: true })
  anchorType!: CommentAnchorType | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  anchorId!: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  anchorLabel!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'resolved_by_user_id',
    foreignKeyConstraintName: 'fk_diagram_comments_resolved_by',
  })
  resolvedBy?: User | null;

  @Column({ type: 'uuid', nullable: true })
  resolvedByUserId!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  editedAt!: Date | null;
}
