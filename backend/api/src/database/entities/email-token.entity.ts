import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';

export type EmailTokenPurpose = 'reset-password' | 'verify-email';

/**
 * A link sent by email: to choose a new password, or to confirm an address.
 * Only the SHA-256 of the token is stored. Each works once, until it expires.
 */
@Entity('email_tokens')
export class EmailToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_email_tokens_user',
  })
  user?: User;

  @Index('ix_email_tokens_user')
  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', length: 20 })
  purpose!: EmailTokenPurpose;

  /** The address it was sent to: what clicking the link proves. */
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Index('uq_email_tokens_token_hash', { unique: true })
  @Column({ type: 'char', length: 64 })
  tokenHash!: string;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
