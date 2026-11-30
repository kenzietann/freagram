import type { DiagramKind } from './diagram-type';

export const DIAGRAM_LAYOUTS = ['dagre', 'elk'] as const;
export type DiagramLayout = (typeof DIAGRAM_LAYOUTS)[number];

/**
 * Diagram themes. The first group ships with Mermaid; the second is
 * Freagram's own, built on Mermaid's `base` theme (see the web app's
 * theme registry for the colours).
 */
export const DIAGRAM_THEMES = [
  'default',
  'neutral',
  'dark',
  'forest',
  'neo',
  'neo-dark',
  'redux',
  'redux-dark',
  'redux-color',
  'redux-dark-color',
  'tidewater',
  'blueprint',
  'ember',
  'graphite',
] as const;
export type DiagramTheme = (typeof DIAGRAM_THEMES)[number];

export const DEFAULT_DIAGRAM_THEME: DiagramTheme = 'default';
/** ELK is Mermaid's own default layout since v12. */
export const DEFAULT_DIAGRAM_LAYOUT: DiagramLayout = 'elk';
export const DEFAULT_DIAGRAM_TITLE = 'Untitled diagram';

/** What the caller may do with a diagram. */
export const ACCESS_ROLES = ['owner', 'editor', 'viewer'] as const;
export type AccessRole = (typeof ACCESS_ROLES)[number];

/** A diagram without its source: what lists and search results return. */
export interface DiagramSummaryDto {
  id: string;
  title: string;
  kind: DiagramKind;
  theme: DiagramTheme;
  layout: DiagramLayout;
  folderId: string | null;
  isFavorite: boolean;
  /** Increments every time the Mermaid source changes. */
  version: number;
  /** The first lines of the source, for previews. */
  excerpt: string;
  /** Size of the source in UTF-8 bytes. */
  sizeBytes: number;
  ownerId: string;
  /** The caller's access level. */
  role: AccessRole;
  createdAt: string;
  updatedAt: string;
  /** Set while the diagram is in the trash. */
  deletedAt: string | null;
}

export interface DiagramDto extends DiagramSummaryDto {
  /** The Mermaid source. */
  code: string;
}

export interface CreateDiagramDto {
  title?: string;
  code?: string;
  folderId?: string | null;
  theme?: DiagramTheme;
  layout?: DiagramLayout;
}

export interface UpdateDiagramDto {
  title?: string;
  code?: string;
  theme?: DiagramTheme;
  layout?: DiagramLayout;
  isFavorite?: boolean;
  folderId?: string | null;
  /**
   * The version the change is based on. Required when `code` is sent (or
   * use an `If-Match` header): the update is rejected with 409 if the
   * diagram has changed since, so nobody's edit is silently overwritten.
   */
  version?: number;
}

export interface MoveDiagramDto {
  folderId: string | null;
}

export const DIAGRAM_SORT_FIELDS = ['updatedAt', 'createdAt', 'title'] as const;
export type DiagramSortField = (typeof DIAGRAM_SORT_FIELDS)[number];
export type SortOrder = 'asc' | 'desc';

export interface ListDiagramsQuery {
  /** Matches the title or the Mermaid source (case-insensitive). */
  search?: string;
  /** A folder id, or `root` for diagrams that are not in any folder. */
  folderId?: string;
  favorite?: boolean;
  /** List the trash instead of the live diagrams. */
  trashed?: boolean;
  sort?: DiagramSortField;
  order?: SortOrder;
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

/** Days a diagram stays restorable in the trash before it is purged. */
export const TRASH_RETENTION_DAYS = 30;

export interface FolderDto {
  id: string;
  name: string;
  parentId: string | null;
  /** Diagrams directly inside this folder (not counting the trash). */
  diagramCount: number;
  createdAt: string;
}

export interface CreateFolderDto {
  name: string;
  parentId?: string | null;
}

export interface UpdateFolderDto {
  name?: string;
  parentId?: string | null;
}

/** Anti-abuse bound on nesting; far deeper than anyone organises by hand. */
export const MAX_FOLDER_DEPTH = 12;

/** Error body of a 409 caused by an outdated `version`. */
export interface VersionConflictBody {
  statusCode: 409;
  code: 'version_conflict';
  message: string;
  currentVersion: number;
}

export const EXCERPT_LENGTH = 280;

export function excerptOf(code: string): string {
  return code.length <= EXCERPT_LENGTH
    ? code
    : `${code.slice(0, EXCERPT_LENGTH)}…`;
}
