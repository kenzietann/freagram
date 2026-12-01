import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DEFAULT_PAGE_SIZE,
  type DiagramVersionDto,
  type DiagramVersionSummaryDto,
  MAX_VERSIONS_PER_DIAGRAM,
  type Paginated,
  VERSION_IDLE_SECONDS,
  VERSION_MAX_BURST_SECONDS,
  type VersionReason,
  type VersionVia,
  utf8ByteLength,
} from '@freagram/shared';
import { DataSource, type EntityManager, In } from 'typeorm';
import type { Principal } from '../auth/principal';
import { sha256Hex } from '../common/crypto';
import { type Diagram, DiagramVersion, User } from '../database/entities';
import { DiagramAccessService } from './diagram-access.service';

/** Who a change is attributed to in the history. */
export interface VersionAuthor {
  /** `user:<id>` or `apiKey:<id>`: tells one author's edits from another's. */
  key: string;
  userId: string | null;
  /** As shown in the history: a person's name, or "<key name> (API)". */
  label: string;
  via: VersionVia;
}

/**
 * Whether further edits may still be merged into this entry: it has not been
 * closed, the last write is recent, and it has not grown too long.
 */
function isOpen(
  entry: Pick<DiagramVersion, 'sealed' | 'lastWriteAt' | 'createdAt'>,
  now: Date,
): boolean {
  return (
    !entry.sealed &&
    now.getTime() - entry.lastWriteAt.getTime() <=
      VERSION_IDLE_SECONDS * 1000 &&
    now.getTime() - entry.createdAt.getTime() <=
      VERSION_MAX_BURST_SECONDS * 1000
  );
}

/** "Ada", "Ada and Grace", "Ada, Grace and Linus", "Ada, Grace and 3 others". */
function groupLabel(names: readonly string[]): string {
  if (names.length === 0) return 'Unknown user';
  if (names.length === 1) return names[0];
  if (names.length <= 3) {
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
}

export function versionNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'version_not_found',
    message: 'Version not found',
  });
}

interface VersionRow {
  id: string;
  diagram_id: string;
  version: number;
  title: string;
  reason: VersionReason;
  via: VersionVia;
  author_label: string;
  created_by_user_id: string | null;
  size_bytes: string | number;
  created_at: Date;
}

@Injectable()
export class VersionsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: DiagramAccessService,
  ) {}

  /** How the principal's changes are attributed. */
  async authorOf(
    principal: Principal,
    via?: VersionVia,
  ): Promise<VersionAuthor> {
    if (principal.kind === 'apiKey') {
      return {
        key: `apiKey:${principal.apiKeyId}`,
        userId: principal.userId,
        label: `${principal.apiKeyName} (API)`,
        via: via ?? principal.via ?? 'api',
      };
    }
    const user = await this.dataSource
      .getRepository(User)
      .findOne({ where: { id: principal.userId }, select: { name: true } });
    return {
      key: `user:${principal.userId}`,
      userId: principal.userId,
      label: user?.name ?? 'Unknown user',
      via: via ?? 'web',
    };
  }

  /**
   * Who a save of live edits is credited to: the one person who typed — or,
   * when several did, all of them together.
   */
  async authorOfLiveEdit(
    manager: EntityManager,
    editorIds: readonly string[],
  ): Promise<VersionAuthor> {
    const ids = [...new Set(editorIds)].sort();
    const users = ids.length
      ? await manager
          .getRepository(User)
          .find({ where: { id: In(ids) }, select: { id: true, name: true } })
      : [];
    const names = users
      .map((user) => user.name)
      .sort((a, b) => a.localeCompare(b));
    if (ids.length === 1) {
      return {
        key: `user:${ids[0]}`,
        userId: ids[0],
        label: names[0] ?? 'Unknown user',
        via: 'web',
      };
    }
    return {
      // Short, stable and unique to this group of people.
      key: `users:${sha256Hex(ids.join(',')).slice(0, 40)}`,
      userId: null,
      label: groupLabel(names),
      via: 'web',
    };
  }

  /**
   * Writes a save of live edits into the history.
   *
   * People typing together share one entry for as long as the stretch of
   * editing lasts, however they take turns: `together` is everyone who has
   * typed in it so far, `recent` those who typed since the last save. When
   * the stretch is over (a pause, an explicit save, five minutes of
   * typing), a new entry starts with only the people who typed just now.
   *
   * @returns who the entry that was written is credited to — the people to
   *          pass as `together` next time
   */
  async recordLiveEdit(
    manager: EntityManager,
    diagram: Pick<Diagram, 'id' | 'version' | 'title' | 'code'>,
    editors: { recent: readonly string[]; together: readonly string[] },
  ): Promise<string[]> {
    const latest = await this.latest(manager, diagram.id);
    const credited = [
      ...new Set(
        latest && isOpen(latest, new Date())
          ? [...editors.together, ...editors.recent]
          : editors.recent,
      ),
    ];
    await this.record(
      manager,
      diagram,
      await this.authorOfLiveEdit(manager, credited),
      { reason: 'edit', seal: false },
    );
    return credited;
  }

  /**
   * Writes the diagram's current state into its history.
   *
   * An `edit` by the author of the newest entry, arriving within the idle
   * window and before the burst gets too long, replaces that entry: typing
   * for a minute produces one entry, not fifty. Anything else — another
   * author, a pause, a creation, a restore, a sealed entry — starts a new
   * one. `seal` closes the entry so the next save cannot be merged into it
   * (explicit saves and API calls are always their own point in history).
   */
  async record(
    manager: EntityManager,
    diagram: Pick<Diagram, 'id' | 'version' | 'title' | 'code'>,
    author: VersionAuthor,
    options: { reason: VersionReason; seal: boolean },
  ): Promise<void> {
    const versions = manager.getRepository(DiagramVersion);
    const now = new Date();
    const latest = await this.latest(manager, diagram.id);

    const sameBurst =
      options.reason === 'edit' &&
      latest !== null &&
      latest.authorKey === author.key &&
      isOpen(latest, now);

    if (sameBurst && latest) {
      await versions.update(
        { id: latest.id },
        {
          code: diagram.code,
          version: diagram.version,
          title: diagram.title,
          lastWriteAt: now,
          sealed: options.seal,
        },
      );
      return;
    }

    await versions.insert({
      diagramId: diagram.id,
      version: diagram.version,
      title: diagram.title,
      code: diagram.code,
      reason: options.reason,
      via: author.via,
      createdByUserId: author.userId,
      authorKey: author.key,
      authorLabel: author.label.slice(0, 260),
      sealed: options.seal,
      lastWriteAt: now,
    });

    // Anti-abuse bound: drop the oldest entries beyond the cap.
    await manager.query(
      `DELETE FROM diagram_versions
        WHERE id IN (
          SELECT id FROM diagram_versions
           WHERE diagram_id = $1
           ORDER BY created_at DESC, version DESC
          OFFSET $2
        )`,
      [diagram.id, MAX_VERSIONS_PER_DIAGRAM],
    );
  }

  /** Closes the newest entry: the next save starts a new one. */
  async seal(manager: EntityManager, diagramId: string): Promise<void> {
    const latest = await this.latest(manager, diagramId);
    if (latest && !latest.sealed) {
      await manager
        .getRepository(DiagramVersion)
        .update({ id: latest.id }, { sealed: true });
    }
  }

  /** History, newest first. Past versions are for people who can edit. */
  async list(
    principal: Principal,
    diagramId: string,
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE,
  ): Promise<Paginated<DiagramVersionSummaryDto>> {
    const { diagram } = await this.access.require(
      principal,
      diagramId,
      'editor',
      { includeTrashed: true },
    );
    const versions = this.dataSource.getRepository(DiagramVersion);
    const total = await versions.countBy({ diagramId });
    const rows: VersionRow[] = await this.dataSource.query(
      `SELECT id, diagram_id, version, title, reason, via, author_label,
              created_by_user_id, octet_length(code) AS size_bytes, created_at
         FROM diagram_versions
        WHERE diagram_id = $1
        ORDER BY created_at DESC, version DESC
        LIMIT $2 OFFSET $3`,
      [diagramId, pageSize, (page - 1) * pageSize],
    );
    const newestId = page === 1 ? rows[0]?.id : undefined;
    return {
      items: rows.map((row) => ({
        id: row.id,
        diagramId: row.diagram_id,
        version: row.version,
        title: row.title,
        reason: row.reason,
        via: row.via,
        authorName: row.author_label,
        authorUserId: row.created_by_user_id,
        sizeBytes: Number(row.size_bytes),
        createdAt: row.created_at.toISOString(),
        isCurrent: row.id === newestId && row.version === diagram.version,
      })),
      total,
      page,
      pageSize,
    };
  }

  async get(
    principal: Principal,
    diagramId: string,
    versionId: string,
  ): Promise<DiagramVersionDto> {
    const { diagram } = await this.access.require(
      principal,
      diagramId,
      'editor',
      { includeTrashed: true },
    );
    const version = await this.find(
      this.dataSource.manager,
      diagramId,
      versionId,
    );
    const latest = await this.latest(this.dataSource.manager, diagramId);
    return {
      id: version.id,
      diagramId: version.diagramId,
      version: version.version,
      title: version.title,
      reason: version.reason,
      via: version.via,
      authorName: version.authorLabel,
      authorUserId: version.createdByUserId,
      sizeBytes: utf8ByteLength(version.code),
      createdAt: version.createdAt.toISOString(),
      isCurrent:
        latest?.id === version.id && version.version === diagram.version,
      code: version.code,
    };
  }

  /** The entry, provided it belongs to this diagram. */
  async find(
    manager: EntityManager,
    diagramId: string,
    versionId: string,
  ): Promise<DiagramVersion> {
    const version = await manager
      .getRepository(DiagramVersion)
      .findOne({ where: { id: versionId, diagramId } });
    if (!version) throw versionNotFound();
    return version;
  }

  private latest(
    manager: EntityManager,
    diagramId: string,
  ): Promise<DiagramVersion | null> {
    return manager.getRepository(DiagramVersion).findOne({
      where: { diagramId },
      order: { createdAt: 'DESC', version: 'DESC' },
    });
  }
}
