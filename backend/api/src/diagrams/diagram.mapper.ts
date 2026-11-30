import {
  type AccessRole,
  type DiagramDto,
  type DiagramSummaryDto,
  excerptOf,
  utf8ByteLength,
} from '@freagram/shared';
import type { Diagram } from '../database/entities';

export function toDiagramDto(diagram: Diagram, role: AccessRole): DiagramDto {
  return {
    id: diagram.id,
    title: diagram.title,
    kind: diagram.kind,
    theme: diagram.theme,
    layout: diagram.layout,
    folderId: diagram.folderId,
    isFavorite: diagram.isFavorite,
    version: diagram.version,
    excerpt: excerptOf(diagram.code),
    sizeBytes: utf8ByteLength(diagram.code),
    ownerId: diagram.ownerId,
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
  owner_id: string;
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
    folderId: row.folder_id,
    isFavorite: row.is_favorite,
    version: row.version,
    excerpt: excerptOf(row.excerpt),
    sizeBytes: Number(row.size_bytes),
    ownerId: row.owner_id,
    role,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    deletedAt: row.deleted_at ? row.deleted_at.toISOString() : null,
  };
}
