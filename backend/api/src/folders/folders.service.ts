import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { type FolderDto, MAX_FOLDER_DEPTH } from '@freagram/shared';
import { DataSource, type EntityManager, QueryFailedError } from 'typeorm';
import { Folder } from '../database/entities';
import { LiveDocuments } from '../live/live-documents';
import type { CreateFolderBody, UpdateFolderBody } from './dto';

function folderNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'folder_not_found',
    message: 'Folder not found',
  });
}

function nameTaken(): ConflictException {
  return new ConflictException({
    code: 'folder_name_taken',
    message: 'A folder with that name already exists here',
  });
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === '23505'
  );
}

interface FolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: Date;
  diagram_count: string;
}

/**
 * Folders are private to their owner. A folder that belongs to someone else
 * is indistinguishable from one that does not exist.
 */
@Injectable()
export class FoldersService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly live: LiveDocuments,
  ) {}

  /** Every folder of the user, flat; the client assembles the tree. */
  async list(userId: string): Promise<FolderDto[]> {
    const rows: FolderRow[] = await this.dataSource.query(
      `SELECT f.id, f.name, f.parent_id, f.created_at,
              COUNT(d.id) AS diagram_count
         FROM folders f
         LEFT JOIN diagrams d
           ON d.folder_id = f.id AND d.deleted_at IS NULL
        WHERE f.owner_id = $1
        GROUP BY f.id
        ORDER BY lower(f.name), f.created_at`,
      [userId],
    );
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      parentId: row.parent_id,
      diagramCount: Number(row.diagram_count),
      createdAt: row.created_at.toISOString(),
    }));
  }

  async create(userId: string, body: CreateFolderBody): Promise<FolderDto> {
    const parentId = body.parentId ?? null;
    if (parentId) {
      await this.requireOwned(userId, parentId);
      const depth = await this.depthOf(this.dataSource.manager, parentId);
      if (depth + 1 > MAX_FOLDER_DEPTH) throw this.tooDeep();
    }
    if (await this.siblingNameTaken(userId, parentId, body.name)) {
      throw nameTaken();
    }
    try {
      const folder = await this.dataSource
        .getRepository(Folder)
        .save({ ownerId: userId, parentId, name: body.name });
      return {
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
        diagramCount: 0,
        createdAt: folder.createdAt.toISOString(),
      };
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
  }

  /** Renames and/or moves a folder. */
  async update(
    userId: string,
    folderId: string,
    body: UpdateFolderBody,
  ): Promise<FolderDto> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const folders = manager.getRepository(Folder);
        const folder = await folders.findOne({
          where: { id: folderId, ownerId: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!folder) throw folderNotFound();

        if (body.name !== undefined) folder.name = body.name;

        if (body.parentId !== undefined && body.parentId !== folder.parentId) {
          const newParentId = body.parentId;
          if (newParentId) {
            if (newParentId === folder.id) throw this.cycle();
            const parent = await folders.findOne({
              where: { id: newParentId, ownerId: userId },
            });
            if (!parent) throw folderNotFound();

            // Moving a folder underneath itself would detach it from the tree.
            const ancestors = await this.ancestorIds(manager, newParentId);
            if (ancestors.includes(folder.id)) throw this.cycle();

            const depth = ancestors.length + 1; // depth of the new parent
            const height = await this.heightOf(manager, folder.id);
            if (depth + height > MAX_FOLDER_DEPTH) throw this.tooDeep();
          }
          folder.parentId = newParentId;
        }
        if (
          await this.siblingNameTaken(
            userId,
            folder.parentId,
            folder.name,
            folder.id,
            manager,
          )
        ) {
          throw nameTaken();
        }
        await folders.save(folder);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
    const updated = (await this.list(userId)).find(
      (folder) => folder.id === folderId,
    );
    if (!updated) throw folderNotFound();
    return updated;
  }

  /**
   * Deletes a folder and all of its sub-folders. The diagrams inside are not
   * destroyed: they move to the trash, where they stay restorable.
   *
   * @returns how many diagrams were moved to the trash
   */
  async remove(userId: string, folderId: string): Promise<{ trashed: number }> {
    const trashedIds = await this.dataSource.transaction(async (manager) => {
      const folder = await manager.getRepository(Folder).findOne({
        where: { id: folderId, ownerId: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!folder) throw folderNotFound();

      const [rows]: [Array<{ id: string }>, number] = await manager.query(
        `WITH RECURSIVE subtree AS (
           SELECT id FROM folders WHERE id = $1
           UNION ALL
           SELECT f.id FROM folders f JOIN subtree s ON f.parent_id = s.id
         )
         UPDATE diagrams
            SET deleted_at = now()
          WHERE folder_id IN (SELECT id FROM subtree)
            AND deleted_at IS NULL
        RETURNING id`,
        [folderId],
      );
      // Sub-folders go with it (ON DELETE CASCADE); the trashed diagrams are
      // detached from the vanished folders (ON DELETE SET NULL).
      await manager.getRepository(Folder).delete({ id: folderId });
      return rows.map((row) => row.id);
    });
    for (const id of trashedIds) this.live.closed(id);
    return { trashed: trashedIds.length };
  }

  /** Throws 404 unless the folder exists and belongs to the user. */
  async requireOwned(userId: string, folderId: string): Promise<void> {
    const exists = await this.dataSource
      .getRepository(Folder)
      .exists({ where: { id: folderId, ownerId: userId } });
    if (!exists) throw folderNotFound();
  }

  /**
   * Friendly pre-check for the common case. The unique index
   * `uq_folders_sibling_name` remains the authority when two requests race.
   */
  private async siblingNameTaken(
    userId: string,
    parentId: string | null,
    name: string,
    exceptFolderId: string | null = null,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<boolean> {
    const rows: unknown[] = await manager.query(
      `SELECT 1
         FROM folders
        WHERE owner_id = $1
          AND parent_id IS NOT DISTINCT FROM $2
          AND lower(name) = lower($3)
          AND ($4::uuid IS NULL OR id <> $4::uuid)
        LIMIT 1`,
      [userId, parentId, name, exceptFolderId],
    );
    return rows.length > 0;
  }

  /** Ids from the folder itself up to its top-level ancestor. */
  private async ancestorIds(
    manager: EntityManager,
    folderId: string,
  ): Promise<string[]> {
    const rows: Array<{ id: string }> = await manager.query(
      `WITH RECURSIVE chain AS (
         SELECT id, parent_id, 1 AS hops FROM folders WHERE id = $1
         UNION ALL
         SELECT f.id, f.parent_id, c.hops + 1
           FROM folders f JOIN chain c ON f.id = c.parent_id
          WHERE c.hops < $2
       )
       SELECT id FROM chain`,
      [folderId, MAX_FOLDER_DEPTH * 2],
    );
    return rows.map((row) => row.id);
  }

  /** 1 for a top-level folder, 2 for its children, and so on. */
  private async depthOf(
    manager: EntityManager,
    folderId: string,
  ): Promise<number> {
    return (await this.ancestorIds(manager, folderId)).length;
  }

  /** Levels in the subtree rooted at the folder (1 if it has no children). */
  private async heightOf(
    manager: EntityManager,
    folderId: string,
  ): Promise<number> {
    const [row]: Array<{ height: number | null }> = await manager.query(
      `WITH RECURSIVE subtree AS (
         SELECT id, 1 AS level FROM folders WHERE id = $1
         UNION ALL
         SELECT f.id, s.level + 1
           FROM folders f JOIN subtree s ON f.parent_id = s.id
          WHERE s.level < $2
       )
       SELECT MAX(level) AS height FROM subtree`,
      [folderId, MAX_FOLDER_DEPTH * 2],
    );
    return Number(row?.height ?? 1);
  }

  private cycle(): BadRequestException {
    return new BadRequestException({
      code: 'folder_cycle',
      message: 'A folder cannot be moved into itself or one of its sub-folders',
    });
  }

  private tooDeep(): BadRequestException {
    return new BadRequestException({
      code: 'folder_too_deep',
      message: `Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep`,
    });
  }
}
