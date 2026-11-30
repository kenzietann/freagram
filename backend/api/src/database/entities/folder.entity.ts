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

@Entity('folders')
// Case-insensitive uniqueness of a name among siblings. It is an expression
// index (COALESCE on parent_id, lower(name)), which TypeORM cannot describe,
// so it is created by the migration and only declared here.
@Index('uq_folders_sibling_name', { synchronize: false })
export class Folder {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({
    name: 'owner_id',
    foreignKeyConstraintName: 'fk_folders_owner',
  })
  owner?: User;

  @Index('ix_folders_owner')
  @Column({ type: 'uuid' })
  ownerId!: string;

  /** Deleting a folder deletes its sub-folders with it. */
  @ManyToOne(() => Folder, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({
    name: 'parent_id',
    foreignKeyConstraintName: 'fk_folders_parent',
  })
  parent?: Folder | null;

  @Index('ix_folders_parent')
  @Column({ type: 'uuid', nullable: true })
  parentId!: string | null;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
