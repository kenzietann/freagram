import type { OAuthProvider } from '@freagram/shared';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from './user.entity';

@Entity('oauth_accounts')
@Unique('uq_oauth_accounts_provider_identity', ['provider', 'providerUserId'])
@Unique('uq_oauth_accounts_user_provider', ['userId', 'provider'])
export class OAuthAccount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 20 })
  provider!: OAuthProvider;

  /** Stable account id at the provider (Google `sub`, GitHub numeric id). */
  @Column({ type: 'varchar', length: 255 })
  providerUserId!: string;

  /** The verified email the provider reported when the account was connected. */
  @Column({ type: 'varchar', length: 320, nullable: true })
  email!: string | null;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_oauth_accounts_user',
  })
  user?: User;

  @Column({ type: 'uuid' })
  userId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
