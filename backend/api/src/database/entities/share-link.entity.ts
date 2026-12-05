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
} from 'typeorm';
import { Diagram } from './diagram.entity';
import { User } from './user.entity';

/**
 * A link that opens a diagram for whoever holds it, until it expires or is
 * revoked. The token is a bearer secret: never logged.
 */
@Entity('share_links')
@Check('ck_share_links_role', `"role" IN ('viewer', 'commenter', 'editor')`)
export class ShareLink {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Diagram, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'diagram_id',
    foreignKeyConstraintName: 'fk_share_links_diagram',
  })
  diagram?: Diagram;

  @Index('ix_share_links_diagram')
  @Column({ type: 'uuid' })
  diagramId!: string;

  /** 256 random bits, URL-safe. */
  @Index('uq_share_links_token', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  token!: string;

  @Column({ type: 'varchar', length: 16 })
  role!: ShareRole;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'created_by_user_id',
    foreignKeyConstraintName: 'fk_share_links_created_by',
  })
  createdBy?: User | null;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId!: string | null;

  /** Null: valid until revoked. */
  @Column({ type: 'timestamptz', nullable: true })
  expiresAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
