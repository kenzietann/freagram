import {
  type AccessRole,
  type DiagramDto,
  type DiagramSummaryDto,
  excerptOf,
  partCountOf,
  utf8ByteLength,
} from '@freagram/shared';
import type { Diagram } from '../database/entities';

/** What a mapper needs to know about the caller's standing. */
export interface DiagramStanding {
  role: AccessRole;
  ownerName: string;
}

export function toDiagramDto(
  diagram: Diagram,
  { role, ownerName }: DiagramStanding,
): DiagramDto {
  // Which folder a diagram is filed in and whether it is starred are the
  // owner's private organisation; people it is shared with do not see them.
  const own = role === 'owner';
  return {
    id: diagram.id,
    title: diagram.title,
    kind: diagram.kind,
    theme: diagram.theme,
    layout: diagram.layout,
    folderId: own ? diagram.folderId : null,
    isFavorite: own ? diagram.isFavorite : false,
    version: diagram.version,
    excerpt: excerptOf(diagram.code),
    sizeBytes: utf8ByteLength(diagram.code),
    parts: partCountOf(diagram.kind, diagram.code),
    ownerId: diagram.ownerId,
    ownerName,
    role,
    createdAt: diagram.createdAt.toISOString(),
    updatedAt: diagram.updatedAt.toISOString(),
    deletedAt: diagram.deletedAt ? diagram.deletedAt.toISOString() : null,
    code: diagram.code,
  };
}

/** Raw row of the list query (see DiagramsService.list). */
export interface DiagramSummaryRow {
  id: string;
  title: string;
  kind: DiagramSummaryDto['kind'];
  theme: DiagramSummaryDto['theme'];
  layout: DiagramSummaryDto['layout'];
  folder_id: string | null;
  is_favorite: boolean;
  version: number;
  excerpt: string;
  size_bytes: number | string;
  parts: number | string;
  owner_id: string;
  owner_name: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export function toDiagramSummaryDto(
  row: DiagramSummaryRow,
  role: AccessRole,
): DiagramSummaryDto {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    theme: row.theme,
    layout: row.layout,
    folderId: role === 'owner' ? row.folder_id : null,
    isFavorite: role === 'owner' ? row.is_favorite : false,
    version: row.version,
    excerpt: excerptOf(row.excerpt),
    sizeBytes: Number(row.size_bytes),
    parts: Number(row.parts),
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    role,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    deletedAt: row.deleted_at ? row.deleted_at.toISOString() : null,
  };
}
