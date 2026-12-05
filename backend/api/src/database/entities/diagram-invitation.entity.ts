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
 * Access promised to an email address that has no account yet. It becomes a
 * Collaborator the first time someone signs in with that (verified) address.
 */
@Entity('diagram_invitations')
@Unique('uq_diagram_invitations_diagram_email', ['diagramId', 'email'])
@Check(
  'ck_diagram_invitations_role',
  `"role" IN ('viewer', 'commenter', 'editor')`,
)
export class DiagramInvitation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Diagram, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'diagram_id',
    foreignKeyConstraintName: 'fk_diagram_invitations_diagram',
  })
  diagram?: Diagram;

  @Column({ type: 'uuid' })
  diagramId!: string;

  /** Trimmed and lower-cased, like users.email. */
  @Index('ix_diagram_invitations_email')
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ type: 'varchar', length: 16 })
  role!: ShareRole;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'invited_by_user_id',
    foreignKeyConstraintName: 'fk_diagram_invitations_invited_by',
  })
  invitedBy?: User | null;

  @Column({ type: 'uuid', nullable: true })
  invitedByUserId!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
