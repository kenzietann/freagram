import type { ApiScope } from '@freagram/shared';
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
import { User } from './user.entity';

/**
 * A credential for agents and scripts: `Authorization: Bearer <key>`.
 *
 * The key is `<prefix>_<secret>`. Only its SHA-256 is stored — the key is
 * shown once, when it is created, and cannot be recovered afterwards. The
 * prefix is kept in the clear so a key can be found, listed and recognised.
 */
@Entity('api_keys')
@Check(
  'ck_api_keys_scopes',
  `cardinality("scopes") > 0 AND "scopes" <@ ARRAY['diagrams:read', 'diagrams:write', 'diagrams:share']::text[]`,
)
export class ApiKey {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_api_keys_user',
  })
  user?: User;

  @Index('ix_api_keys_user')
  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Index('uq_api_keys_prefix', { unique: true })
  @Column({ type: 'varchar', length: 16 })
  prefix!: string;

  /** SHA-256 (hex) of the complete key. Never logged. */
  @Column({ type: 'char', length: 64 })
  keyHash!: string;

  @Column({ type: 'text', array: true })
  scopes!: ApiScope[];

  @Column({ type: 'timestamptz', nullable: true })
  lastUsedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
