import type { ApiScope } from './auth';

/** Where the MCP endpoint lives, relative to the app's origin. */
export const MCP_PATH = '/mcp';
export const MCP_SERVER_NAME = 'freagram';

/** URI scheme of diagram resources: `diagram://<id>`. */
export const DIAGRAM_URI_SCHEME = 'diagram';
export const DIAGRAM_URI_TEMPLATE = 'diagram://{id}';
/** Media type of Mermaid source. */
export const MERMAID_MIME_TYPE = 'text/vnd.mermaid';

export function diagramUri(id: string): string {
  return `${DIAGRAM_URI_SCHEME}://${id}`;
}

export interface McpToolInfo {
  /** The name agents call the tool by. */
  name: string;
  /** A few words, for lists and menus. */
  title: string;
  /** One sentence, for people deciding whether to connect an agent. */
  summary: string;
  /** What an API key needs to be allowed to call it. */
  scope: ApiScope;
  /** True if the tool can remove or overwrite something. */
  destructive: boolean;
}

/**
 * Every tool of the MCP server, in the order they are presented. The server
 * registers exactly these (a test keeps the two in step) and the "Connect an
 * AI agent" page lists them, so what is promised is what exists.
 */
export const MCP_TOOLS = [
  {
    name: 'list_diagrams',
    title: 'List diagrams',
    summary: 'List your diagrams, or the ones shared with you, by folder.',
    scope: 'diagrams:read',
    destructive: false,
  },
  {
    name: 'search_diagrams',
    title: 'Search diagrams',
    summary: 'Find diagrams by words in their title or Mermaid code.',
    scope: 'diagrams:read',
    destructive: false,
  },
  {
    name: 'get_diagram',
    title: 'Get a diagram',
    summary: 'Read a diagram: its Mermaid code, version and settings.',
    scope: 'diagrams:read',
    destructive: false,
  },
  {
    name: 'create_diagram',
    title: 'Create a diagram',
    summary: 'Create a new diagram from Mermaid code.',
    scope: 'diagrams:write',
    destructive: false,
  },
  {
    name: 'update_diagram',
    title: 'Update a diagram',
    summary:
      "Replace a diagram's Mermaid code, safely: never overwrites someone else's newer edit.",
    scope: 'diagrams:write',
    destructive: true,
  },
  {
    name: 'rename_diagram',
    title: 'Rename a diagram',
    summary: "Change a diagram's title.",
    scope: 'diagrams:write',
    destructive: false,
  },
  {
    name: 'move_diagram',
    title: 'Move a diagram',
    summary: 'File a diagram in a folder, or back at the top level.',
    scope: 'diagrams:write',
    destructive: false,
  },
  {
    name: 'delete_diagram',
    title: 'Delete a diagram',
    summary: 'Move a diagram to the trash (restorable for 30 days).',
    scope: 'diagrams:write',
    destructive: true,
  },
  {
    name: 'restore_diagram',
    title: 'Restore a diagram',
    summary: 'Take a diagram back out of the trash.',
    scope: 'diagrams:write',
    destructive: false,
  },
  {
    name: 'list_folders',
    title: 'List folders',
    summary: 'List your folders and how they nest.',
    scope: 'diagrams:read',
    destructive: false,
  },
  {
    name: 'create_folder',
    title: 'Create a folder',
    summary: 'Create a folder, optionally inside another one.',
    scope: 'diagrams:write',
    destructive: false,
  },
  {
    name: 'validate_mermaid',
    title: 'Validate Mermaid code',
    summary: 'Check Mermaid code and get the line of the first error.',
    scope: 'diagrams:read',
    destructive: false,
  },
  {
    name: 'render_diagram',
    title: 'Render a diagram',
    summary: 'Get a picture (PNG or SVG) of a diagram or of Mermaid code.',
    scope: 'diagrams:read',
    destructive: false,
  },
  {
    name: 'get_diagram_history',
    title: 'Get version history',
    summary: "List a diagram's past versions, or read one of them.",
    scope: 'diagrams:read',
    destructive: false,
  },
  {
    name: 'restore_version',
    title: 'Restore a version',
    summary: 'Make a past version current again (as a new version).',
    scope: 'diagrams:write',
    destructive: true,
  },
  {
    name: 'create_share_link',
    title: 'Create a share link',
    summary: 'Create a link that shows a diagram to anyone who has it.',
    scope: 'diagrams:write',
    destructive: false,
  },
] as const satisfies readonly McpToolInfo[];

export type McpToolName = (typeof MCP_TOOLS)[number]['name'];
