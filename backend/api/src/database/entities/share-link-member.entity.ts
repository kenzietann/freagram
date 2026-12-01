import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { ShareLink } from './share-link.entity';
import { User } from './user.entity';

/**
 * A signed-in person who added a shared diagram to their account through a
 * link. The access is the link's: it ends the moment the link expires or is
 * revoked, without touching these rows.
 */
@Entity('share_link_members')
@Unique('uq_share_link_members_link_user', ['shareLinkId', 'userId'])
export class ShareLinkMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ShareLink, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'share_link_id',
    foreignKeyConstraintName: 'fk_share_link_members_link',
  })
  shareLink?: ShareLink;

  @Column({ type: 'uuid' })
  shareLinkId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_share_link_members_user',
  })
  user?: User;

  @Index('ix_share_link_members_user')
  @Column({ type: 'uuid' })
  userId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  joinedAt!: Date;
}
