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
  // Mermaid's own default look; ours (`default`) is its "redux".
  'classic',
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
  'blueline',
  'blueprint',
  'ember',
  'graphite',
] as const;
export type DiagramTheme = (typeof DIAGRAM_THEMES)[number];

export const DEFAULT_DIAGRAM_THEME: DiagramTheme = 'default';
/** ELK is Mermaid's own default layout since v12. */
export const DEFAULT_DIAGRAM_LAYOUT: DiagramLayout = 'elk';
export const DEFAULT_DIAGRAM_TITLE = 'Untitled diagram';

/**
 * What the caller may do with a diagram, strongest first. A commenter sees
 * it like a viewer and may also leave comments on it.
 */
export const ACCESS_ROLES = ['owner', 'editor', 'commenter', 'viewer'] as const;
export type AccessRole = (typeof ACCESS_ROLES)[number];

/** A diagram without its source: what lists and search results return. */
export interface DiagramSummaryDto {
  id: string;
  title: string;
  kind: DiagramKind;
  theme: DiagramTheme;
  layout: DiagramLayout;
  /** The owner's folder; always null for diagrams shared with the caller. */
  folderId: string | null;
  /** The owner's star; always false for diagrams shared with the caller. */
  isFavorite: boolean;
  /** Increments every time the Mermaid source changes. */
  version: number;
  /** The first lines of the source, for previews. */
  excerpt: string;
  /** Size of the source in UTF-8 bytes. */
  sizeBytes: number;
  /**
   * How many groups (`subgraph`) a flowchart is made of; 0 for any other
   * kind of diagram. A flowchart of several is shown as a stack of them.
   */
  parts: number;
  ownerId: string;
  /** Who it belongs to — the caller themself unless it was shared with them. */
  ownerName: string;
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
  /**
   * Mark this state as a point of its own in the version history (an
   * explicit "Save"), rather than merging it with neighbouring autosaves.
   */
  checkpoint?: boolean;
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
  /**
   * List the diagrams other people shared with the caller instead of the
   * caller's own. Cannot be combined with `folderId`, `favorite` or `trashed`,
   * which describe the owner's private organisation.
   */
  shared?: boolean;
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

/**
 * Lines that open a group, as `partCountOf` counts them. The list query
 * counts the same in SQL (DiagramsService.list): keep the two alike.
 */
const SUBGRAPH_LINE = /^[ \t]*subgraph\b/gm;

/** How many groups (`subgraph`) a flowchart's source opens; 0 otherwise. */
export function partCountOf(kind: DiagramKind, code: string): number {
  return kind === 'flowchart' ? (code.match(SUBGRAPH_LINE)?.length ?? 0) : 0;
}

export function excerptOf(code: string): string {
  return code.length <= EXCERPT_LENGTH
    ? code
    : `${code.slice(0, EXCERPT_LENGTH)}…`;
}

// --- Version history ---------------------------------------------------------------

/** Why a version exists. */
export const VERSION_REASONS = ['create', 'edit', 'restore'] as const;
export type VersionReason = (typeof VERSION_REASONS)[number];

/** How the change arrived. */
export const VERSION_VIAS = ['web', 'api', 'mcp'] as const;
export type VersionVia = (typeof VERSION_VIAS)[number];

/** A point in a diagram's history, without the source. */
export interface DiagramVersionSummaryDto {
  id: string;
  diagramId: string;
  /** The diagram's version counter at that point. */
  version: number;
  title: string;
  reason: VersionReason;
  via: VersionVia;
  /** "Ada Lovelace", or "<key name> (API)" for changes made with an API key. */
  authorName: string;
  authorUserId: string | null;
  sizeBytes: number;
  createdAt: string;
  /** True for the entry that matches what the diagram contains now. */
  isCurrent: boolean;
}

export interface DiagramVersionDto extends DiagramVersionSummaryDto {
  code: string;
}

/**
 * Saves by one author closer together than this belong to the same burst of
 * editing and share one history entry…
 */
export const VERSION_IDLE_SECONDS = 30;
/** …but a burst never spans more than this, so long sessions keep a trail. */
export const VERSION_MAX_BURST_SECONDS = 5 * 60;
/**
 * Anti-abuse bound on stored history: beyond this the oldest entries of a
 * diagram are dropped. (At one entry per editing burst this is years of work.)
 */
export const MAX_VERSIONS_PER_DIAGRAM = 1000;
