import type { ShareRole } from '@freagram/shared';
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Diagram } from './diagram.entity';
import { User } from './user.entity';

/**
 * A person the owner gave access to a diagram, by email. At most one row per
 * person and diagram; the owner is never a collaborator on their own diagram.
 */
@Entity('collaborators')
@Unique('uq_collaborators_diagram_user', ['diagramId', 'userId'])
@Check('ck_collaborators_role', `"role" IN ('viewer', 'commenter', 'editor')`)
export class Collaborator {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Diagram, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'diagram_id',
    foreignKeyConstraintName: 'fk_collaborators_diagram',
  })
  diagram?: Diagram;

  @Column({ type: 'uuid' })
  diagramId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_collaborators_user',
  })
  user?: User;

  /** Indexed for "what was shared with me". */
  @Index('ix_collaborators_user')
  @Column({ type: 'uuid' })
  userId!: string;

  /**
   * The address the invitation was made out to (trimmed, lower-cased). It is
   * what the owner sees — not the person's primary address, which may be a
   * different one they never shared with the owner.
   */
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ type: 'varchar', length: 16 })
  role!: ShareRole;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'invited_by_user_id',
    foreignKeyConstraintName: 'fk_collaborators_invited_by',
  })
  invitedBy?: User | null;

  @Column({ type: 'uuid', nullable: true })
  invitedByUserId!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
