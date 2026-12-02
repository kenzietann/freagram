import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Always stored trimmed and lower-cased; see normalizeEmail(). */
  @Index('uq_users_email', { unique: true })
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  /** Lower-case; set by people who sign up with a password. */
  @Index('uq_users_username', { unique: true })
  @Column({ type: 'varchar', length: 30, nullable: true })
  username!: string | null;

  /** scrypt; see auth/passwords.ts. Never leaves the API (toUserDto). */
  @Column({ type: 'text', nullable: true })
  passwordHash!: string | null;

  /**
   * Whether Google or GitHub has vouched for the address. A password sign-up
   * has not: until then the address must not bring in anything shared with it.
   */
  @Column({ type: 'boolean', default: true })
  emailVerified!: boolean;

  @Column({ type: 'text', nullable: true })
  avatarUrl!: string | null;

  /**
   * When the person agreed to the privacy policy, and to which one
   * (PRIVACY_POLICY_VERSION). Null for accounts made before there was one.
   */
  @Column({ type: 'timestamptz', nullable: true })
  privacyAcceptedAt!: Date | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  privacyVersion!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}
