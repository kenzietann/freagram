import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DEFAULT_DIAGRAM_CODE,
  DEFAULT_DIAGRAM_LAYOUT,
  DEFAULT_DIAGRAM_THEME,
  DEFAULT_DIAGRAM_TITLE,
  DEFAULT_PAGE_SIZE,
  type DiagramDto,
  type DiagramSortField,
  type DiagramSummaryDto,
  EXCERPT_LENGTH,
  MAX_TITLE_LENGTH,
  type Paginated,
  TRASH_RETENTION_DAYS,
  type VersionConflictBody,
  detectDiagramKind,
} from '@freagram/shared';
import { DataSource } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm';
import type { Principal } from '../auth/principal';
import { escapeLike } from '../common/http';
import { Diagram, User } from '../database/entities';
import { LiveDocuments } from '../live/live-documents';
import { FoldersService } from '../folders/folders.service';
import {
  DiagramAccessService,
  diagramNotFound,
  grantsSql,
} from './diagram-access.service';
import {
  type DiagramSummaryRow,
  toDiagramDto,
  toDiagramSummaryDto,
} from './diagram.mapper';
import type {
  CreateDiagramBody,
  ListDiagramsParams,
  UpdateDiagramBody,
} from './dto';
import { type VersionAuthor, VersionsService } from './versions.service';

const SORT_COLUMNS: Record<DiagramSortField, string> = {
  updatedAt: 'd.updatedAt',
  createdAt: 'd.createdAt',
  // Case-insensitive, via the `title_sort` projection below.
  title: 'title_sort',
};

function versionConflict(currentVersion: number): ConflictException {
  const body: VersionConflictBody = {
    statusCode: 409,
    code: 'version_conflict',
    message:
      'The diagram has changed since the version you started from. ' +
      'Fetch it again, re-apply your change and retry with the new version.',
    currentVersion,
  };
  return new ConflictException(body);
}

@Injectable()
export class DiagramsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: DiagramAccessService,
    private readonly folders: FoldersService,
    private readonly versions: VersionsService,
    private readonly live: LiveDocuments,
  ) {}

  private get diagrams() {
    return this.dataSource.getRepository(Diagram);
  }

  /**
   * The principal's own diagrams (or their trash) — or, with `shared`, the
   * diagrams other people shared with them. Newest edits first by default.
   */
  async list(
    principal: Principal,
    query: ListDiagramsParams,
  ): Promise<Paginated<DiagramSummaryDto>> {
    // Lists and search look at many diagrams at once: save whatever people
    // editing live typed a moment ago, wherever that is.
    await this.live.flushAll();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const sort = query.sort ?? 'updatedAt';
    const order =
      (query.order ?? (sort === 'title' ? 'asc' : 'desc')) === 'asc'
        ? 'ASC'
        : 'DESC';

    if (
      query.shared &&
      (query.folderId !== undefined ||
        query.favorite !== undefined ||
        query.trashed)
    ) {
      throw new BadRequestException({
        code: 'invalid_query',
        message:
          'Diagrams shared with you have no folder, favourite or trash state: ' +
          '"shared" cannot be combined with "folderId", "favorite" or "trashed".',
      });
    }

    const builder = this.diagrams
      .createQueryBuilder('d')
      .innerJoin(User, 'o', 'o.id = d.ownerId')
      .setParameter('userId', principal.userId);
    if (query.shared) {
      builder
        .where('d.ownerId <> :userId')
        .andWhere(
          `d.id IN (SELECT g.diagram_id FROM (${grantsSql(':userId')}) g)`,
        );
    } else {
      builder.where('d.ownerId = :userId');
    }

    if (query.trashed) {
      builder.withDeleted().andWhere('d.deletedAt IS NOT NULL');
    }
    if (query.folderId === 'root') {
      builder.andWhere('d.folderId IS NULL');
    } else if (query.folderId) {
      builder.andWhere('d.folderId = :folderId', { folderId: query.folderId });
    }
    if (query.favorite !== undefined) {
      builder.andWhere('d.isFavorite = :favorite', {
        favorite: query.favorite,
      });
    }
    const search = query.search?.trim();
    if (search) {
      builder.andWhere('(d.title ILIKE :pattern OR d.code ILIKE :pattern)', {
        pattern: `%${escapeLike(search)}%`,
      });
    }

    const total = await builder.getCount();

    // The source can be up to 1 MB per diagram, so lists only ever carry an
    // excerpt and the size — never the full text.
    const rows = await builder
      .select('d.id', 'id')
      .addSelect('d.title', 'title')
      .addSelect('d.kind', 'kind')
      .addSelect('d.theme', 'theme')
      .addSelect('d.layout', 'layout')
      .addSelect('d.folderId', 'folder_id')
      .addSelect('d.isFavorite', 'is_favorite')
      .addSelect('d.version', 'version')
      .addSelect(`LEFT(d.code, ${EXCERPT_LENGTH + 1})`, 'excerpt')
      .addSelect('octet_length(d.code)', 'size_bytes')
      // As partCountOf counts them: lines that open a group.
      .addSelect(
        `CASE WHEN d.kind = 'flowchart'
              THEN regexp_count(d.code, '^[ \\t]*subgraph\\M', 1, 'n')
              ELSE 0 END`,
        'parts',
      )
      .addSelect('d.ownerId', 'owner_id')
      .addSelect('o.name', 'owner_name')
      // 3 = editor, 2 = commenter, 1 = viewer; null for the caller's own.
      .addSelect(
        query.shared
          ? `(SELECT MAX(CASE g.role WHEN 'editor' THEN 3
                                     WHEN 'commenter' THEN 2 ELSE 1 END)
                FROM (${grantsSql(':userId')}) g
               WHERE g.diagram_id = d.id)`
          : 'NULL',
        'access_rank',
      )
      .addSelect('d.createdAt', 'created_at')
      .addSelect('d.updatedAt', 'updated_at')
      .addSelect('d.deletedAt', 'deleted_at')
      .addSelect('LOWER(d.title)', 'title_sort')
      .orderBy(SORT_COLUMNS[sort], order)
      .addOrderBy('d.id', 'ASC')
      .offset((page - 1) * pageSize)
      .limit(pageSize)
      .getRawMany<DiagramSummaryRow & { access_rank: number | null }>();

    return {
      items: rows.map((row) =>
        toDiagramSummaryDto(
          row,
          row.access_rank === null
            ? 'owner'
            : Number(row.access_rank) >= 3
              ? 'editor'
              : Number(row.access_rank) === 2
                ? 'commenter'
                : 'viewer',
        ),
      ),
      total,
      page,
      pageSize,
    };
  }

  async get(principal: Principal, id: string): Promise<DiagramDto> {
    const access = await this.access.require(principal, id, 'viewer', {
      includeTrashed: true,
    });
    return toDiagramDto(access.diagram, access);
  }

  async create(
    principal: Principal,
    body: CreateDiagramBody,
  ): Promise<DiagramDto> {
    const folderId = body.folderId ?? null;
    if (folderId) await this.folders.requireOwned(principal.userId, folderId);

    const code = body.code ?? DEFAULT_DIAGRAM_CODE;
    const author = await this.versions.authorOf(principal);
    const id = await this.insertWithHistory(author, {
      ownerId: principal.userId,
      folderId,
      title: body.title ?? DEFAULT_DIAGRAM_TITLE,
      code,
      kind: detectDiagramKind(code),
      theme: body.theme ?? DEFAULT_DIAGRAM_THEME,
      layout: body.layout ?? DEFAULT_DIAGRAM_LAYOUT,
    });
    return this.get(principal, id);
  }

  /** Inserts a diagram together with the first entry of its history. */
  private insertWithHistory(
    author: VersionAuthor,
    values: Pick<
      Diagram,
      'ownerId' | 'folderId' | 'title' | 'code' | 'kind' | 'theme' | 'layout'
    >,
  ): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.getRepository(Diagram).save(values);
      await this.versions.record(manager, saved, author, {
        reason: 'create',
        seal: true,
      });
      return saved.id;
    });
  }

  /**
   * Changes any subset of title, source, theme, layout, favourite and folder.
   *
   * Changing the source requires the version the change is based on. The
   * write is a single conditional UPDATE, so two writers starting from the
   * same version can never both succeed.
   */
  async update(
    principal: Principal,
    id: string,
    body: UpdateDiagramBody,
    ifMatchVersion?: number,
  ): Promise<DiagramDto> {
    const expectedVersion = body.version ?? ifMatchVersion;
    const access = await this.access.require(principal, id, 'editor');
    const { diagram, role } = access;

    // Where a diagram is filed and whether it is starred are the owner's
    // private organisation, not something collaborators change.
    const organising =
      body.folderId !== undefined || body.isFavorite !== undefined;
    if (organising && role !== 'owner') {
      throw new ForbiddenException({
        code: 'insufficient_access',
        message: 'Only the owner of this diagram can move or star it',
      });
    }

    if (body.code !== undefined && expectedVersion === undefined) {
      throw new HttpException(
        {
          code: 'version_required',
          message:
            'Updating the code requires the version you are editing: send ' +
            '"version" in the body or an If-Match header.',
        },
        HttpStatus.PRECONDITION_REQUIRED,
      );
    }
    if (expectedVersion !== undefined && expectedVersion !== diagram.version) {
      throw versionConflict(diagram.version);
    }
    if (body.folderId) {
      await this.folders.requireOwned(diagram.ownerId, body.folderId);
    }

    const changes: QueryDeepPartialEntity<Diagram> = {};
    let contentChanged = false;

    if (body.title !== undefined && body.title !== diagram.title) {
      changes.title = body.title;
      contentChanged = true;
    }
    if (body.code !== undefined && body.code !== diagram.code) {
      changes.code = body.code;
      changes.kind = detectDiagramKind(body.code);
      changes.version = () => '"version" + 1';
      contentChanged = true;
    }
    if (body.theme !== undefined) changes.theme = body.theme;
    if (body.layout !== undefined) changes.layout = body.layout;
    if (body.isFavorite !== undefined) changes.isFavorite = body.isFavorite;
    if (body.folderId !== undefined) changes.folderId = body.folderId;
    if (contentChanged) changes.updatedAt = () => 'now()';

    const codeChanged = changes.code !== undefined;
    // Explicit saves and API calls are always their own point in history.
    const seal = body.checkpoint === true || principal.kind === 'apiKey';

    if (Object.keys(changes).length === 0) {
      if (body.checkpoint) {
        await this.versions.seal(this.dataSource.manager, id);
      }
      return toDiagramDto(diagram, access);
    }

    const author = codeChanged ? await this.versions.authorOf(principal) : null;

    const current = await this.dataSource.transaction(async (manager) => {
      const update = manager
        .getRepository(Diagram)
        .createQueryBuilder()
        .update(Diagram)
        .set(changes)
        .where('id = :id', { id })
        .andWhere('deleted_at IS NULL');
      if (expectedVersion !== undefined) {
        update.andWhere('version = :expectedVersion', { expectedVersion });
      }
      const result = await update.execute();

      const row = await manager
        .getRepository(Diagram)
        .findOne({ where: { id } });
      if (!row) throw diagramNotFound();
      // Someone else's write got in first: nothing was changed.
      if (!result.affected) throw versionConflict(row.version);

      if (author) {
        await this.versions.record(manager, row, author, {
          reason: 'edit',
          seal,
        });
      } else if (body.checkpoint) {
        await this.versions.seal(manager, id);
      }
      return row;
    });
    // Whoever has the diagram open sees the change as it happens.
    await this.live.changed(id);
    return toDiagramDto(current, access);
  }

  /**
   * Makes a past version the current one. History is never rewritten: the
   * restored state becomes a new entry on top.
   */
  async restoreVersion(
    principal: Principal,
    id: string,
    versionId: string,
    expectedVersion?: number,
  ): Promise<DiagramDto> {
    const access = await this.access.require(principal, id, 'editor');
    const { diagram } = access;
    if (expectedVersion !== undefined && expectedVersion !== diagram.version) {
      throw versionConflict(diagram.version);
    }
    const author = await this.versions.authorOf(principal);

    const current = await this.dataSource.transaction(async (manager) => {
      const version = await this.versions.find(manager, id, versionId);
      const update = manager
        .getRepository(Diagram)
        .createQueryBuilder()
        .update(Diagram)
        .set({
          code: version.code,
          kind: detectDiagramKind(version.code),
          version: () => '"version" + 1',
          updatedAt: () => 'now()',
        })
        .where('id = :id', { id })
        .andWhere('deleted_at IS NULL')
        .andWhere('version = :base', { base: diagram.version });
      const result = await update.execute();

      const row = await manager
        .getRepository(Diagram)
        .findOne({ where: { id } });
      if (!row) throw diagramNotFound();
      if (!result.affected) throw versionConflict(row.version);

      await this.versions.record(manager, row, author, {
        reason: 'restore',
        seal: true,
      });
      return row;
    });
    await this.live.changed(id);
    return toDiagramDto(current, access);
  }

  /** Moves the diagram to the trash. Restorable for 30 days. */
  async trash(principal: Principal, id: string): Promise<void> {
    await this.access.require(principal, id, 'owner', {
      includeTrashed: true,
    });
    await this.diagrams
      .createQueryBuilder()
      .softDelete()
      .where('id = :id', { id })
      .andWhere('deleted_at IS NULL')
      .execute();
    this.live.closed(id);
  }

  async restore(principal: Principal, id: string): Promise<DiagramDto> {
    await this.access.require(principal, id, 'owner', {
      includeTrashed: true,
    });
    await this.diagrams.restore({ id });
    return this.get(principal, id);
  }

  /** Irreversibly deletes a diagram that is already in the trash. */
  async deletePermanently(principal: Principal, id: string): Promise<void> {
    const { diagram } = await this.access.require(principal, id, 'owner', {
      includeTrashed: true,
    });
    if (!diagram.deletedAt) {
      throw new ConflictException({
        code: 'not_in_trash',
        message:
          'Only diagrams in the trash can be permanently deleted. Move it to the trash first.',
      });
    }
    await this.diagrams.delete({ id });
    this.live.closed(id);
  }

  async emptyTrash(principal: Principal): Promise<{ deleted: number }> {
    const result = await this.diagrams
      .createQueryBuilder()
      .delete()
      .from(Diagram)
      .where('owner_id = :userId', { userId: principal.userId })
      .andWhere('deleted_at IS NOT NULL')
      .execute();
    return { deleted: result.affected ?? 0 };
  }

  /** Copies a diagram the principal can see into their own space. */
  async duplicate(principal: Principal, id: string): Promise<DiagramDto> {
    const { diagram, role } = await this.access.require(
      principal,
      id,
      'viewer',
    );
    const suffix = ' (copy)';
    const author = await this.versions.authorOf(principal);
    const copyId = await this.insertWithHistory(author, {
      ownerId: principal.userId,
      // A copy of someone else's diagram starts at the top level.
      folderId: role === 'owner' ? diagram.folderId : null,
      title: diagram.title.slice(0, MAX_TITLE_LENGTH - suffix.length) + suffix,
      code: diagram.code,
      kind: diagram.kind,
      theme: diagram.theme,
      layout: diagram.layout,
    });
    return this.get(principal, copyId);
  }

  /**
   * Permanently removes diagrams that have been in the trash for longer than
   * the retention period. Called by TrashPurgeService.
   */
  async purgeExpiredTrash(now = new Date()): Promise<number> {
    const cutoff = new Date(
      now.getTime() - TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    );
    const result = await this.diagrams
      .createQueryBuilder()
      .delete()
      .from(Diagram)
      .where('deleted_at IS NOT NULL')
      .andWhere('deleted_at < :cutoff', { cutoff })
      .execute();
    return result.affected ?? 0;
  }
}
