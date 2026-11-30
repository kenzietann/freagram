import {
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
import { Diagram } from '../database/entities';
import { FoldersService } from '../folders/folders.service';
import {
  DiagramAccessService,
  diagramNotFound,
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
  ) {}

  private get diagrams() {
    return this.dataSource.getRepository(Diagram);
  }

  /** The principal's own diagrams (or their trash), newest edits first. */
  async list(
    principal: Principal,
    query: ListDiagramsParams,
  ): Promise<Paginated<DiagramSummaryDto>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const sort = query.sort ?? 'updatedAt';
    const order =
      (query.order ?? (sort === 'title' ? 'asc' : 'desc')) === 'asc'
        ? 'ASC'
        : 'DESC';

    const builder = this.diagrams
      .createQueryBuilder('d')
      .where('d.ownerId = :userId', { userId: principal.userId });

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
      .addSelect('d.ownerId', 'owner_id')
      .addSelect('d.createdAt', 'created_at')
      .addSelect('d.updatedAt', 'updated_at')
      .addSelect('d.deletedAt', 'deleted_at')
      .addSelect('LOWER(d.title)', 'title_sort')
      .orderBy(SORT_COLUMNS[sort], order)
      .addOrderBy('d.id', 'ASC')
      .offset((page - 1) * pageSize)
      .limit(pageSize)
      .getRawMany<DiagramSummaryRow>();

    return {
      items: rows.map((row) => toDiagramSummaryDto(row, 'owner')),
      total,
      page,
      pageSize,
    };
  }

  async get(principal: Principal, id: string): Promise<DiagramDto> {
    const { diagram, role } = await this.access.require(
      principal,
      id,
      'viewer',
      { includeTrashed: true },
    );
    return toDiagramDto(diagram, role);
  }

  async create(
    principal: Principal,
    body: CreateDiagramBody,
  ): Promise<DiagramDto> {
    const folderId = body.folderId ?? null;
    if (folderId) await this.folders.requireOwned(principal.userId, folderId);

    const code = body.code ?? DEFAULT_DIAGRAM_CODE;
    const saved = await this.diagrams.save({
      ownerId: principal.userId,
      folderId,
      title: body.title ?? DEFAULT_DIAGRAM_TITLE,
      code,
      kind: detectDiagramKind(code),
      theme: body.theme ?? DEFAULT_DIAGRAM_THEME,
      layout: body.layout ?? DEFAULT_DIAGRAM_LAYOUT,
    });
    return this.get(principal, saved.id);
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
    const { diagram, role } = await this.access.require(
      principal,
      id,
      'editor',
    );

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

    if (Object.keys(changes).length === 0) return toDiagramDto(diagram, role);

    const update = this.diagrams
      .createQueryBuilder()
      .update(Diagram)
      .set(changes)
      .where('id = :id', { id })
      .andWhere('deleted_at IS NULL');
    if (expectedVersion !== undefined) {
      update.andWhere('version = :expectedVersion', { expectedVersion });
    }
    const result = await update.execute();

    const current = await this.diagrams.findOne({ where: { id } });
    if (!current) throw diagramNotFound();
    if (!result.affected) throw versionConflict(current.version);
    return toDiagramDto(current, role);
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
    const saved = await this.diagrams.save({
      ownerId: principal.userId,
      // A copy of someone else's diagram starts at the top level.
      folderId: role === 'owner' ? diagram.folderId : null,
      title: diagram.title.slice(0, MAX_TITLE_LENGTH - suffix.length) + suffix,
      code: diagram.code,
      kind: diagram.kind,
      theme: diagram.theme,
      layout: diagram.layout,
    });
    return this.get(principal, saved.id);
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
