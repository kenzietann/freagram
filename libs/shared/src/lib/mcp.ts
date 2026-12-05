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
    scope: 'diagrams:share',
    destructive: false,
  },
  {
    name: 'list_comments',
    title: 'List comments',
    summary: 'Read the comments on a diagram, open and resolved.',
    scope: 'diagrams:read',
    destructive: false,
  },
  {
    name: 'add_comment',
    title: 'Add a comment',
    summary: 'Comment on a diagram or a part of it, or reply to a comment.',
    scope: 'diagrams:write',
    destructive: false,
  },
  {
    name: 'resolve_comment',
    title: 'Resolve a comment',
    summary: 'Mark a comment thread as resolved, or open it again.',
    scope: 'diagrams:write',
    destructive: false,
  },
] as const satisfies readonly McpToolInfo[];

export type McpToolName = (typeof MCP_TOOLS)[number]['name'];

export interface McpPromptInfo {
  /** The name clients list the prompt by (often as a slash command). */
  name: string;
  /** A few words, for lists and menus. */
  title: string;
  /** One sentence, for people deciding whether to connect an agent. */
  summary: string;
  /** What an API key or connected app needs for the server to offer it. */
  scope: ApiScope;
}

/**
 * Every prompt of the MCP server: ready-made instructions a person picks in
 * their AI app (Claude shows them in the "+" menu, other clients as slash
 * commands). Like the tools, the server offers exactly these.
 */
export const MCP_PROMPTS = [
  {
    name: 'visualize_text',
    title: 'Visualize text',
    summary:
      'Draw a text as 3–4 different kinds of diagram, then keep the one you pick.',
    scope: 'diagrams:write',
  },
] as const satisfies readonly McpPromptInfo[];

export type McpPromptName = (typeof MCP_PROMPTS)[number]['name'];

/**
 * What `visualize_text` asks the agent to do with a text: draft several
 * kinds of diagram, check and show each, and save only the one the person
 * chooses. All the thinking is done by the person's own AI; Freagram
 * checks, draws and keeps.
 */
export function visualizeTextPrompt(text: string): string {
  return `Turn the text below into a diagram in Freagram. Let me choose between a few different ways of drawing it, then keep only the one I pick.

1. Read the text and work out what it is really about: steps, causes and effects, ideas and how they branch, events in time, actors talking to each other, parts and how they relate.
2. Draft 3 or 4 Mermaid diagrams of it, each of a different kind:
   - a flowchart (the steps, decisions or causes);
   - a mindmap (the main idea and how it branches);
   - a timeline, if anything in the text happens in order over time (otherwise skip it);
   - the kind that fits this text best, if it is none of the above (a sequence, state, class, entity-relationship, quadrant, journey or pie chart diagram…).
   Keep each one to the essentials: short labels, in the language of the text, nothing invented that the text does not say.
3. Check every draft with validate_mermaid and fix whatever it reports, until each one is valid.
4. Show them to me: call render_diagram with each draft's code, so that I see the pictures (if you cannot show images, give me each draft's Mermaid code instead). Number them, and say in one line what each one shows best.
5. Ask me which one to keep. I may also ask for changes first: redraw and show it again. Do not save anything before I have chosen.
6. Save only the one I chose, with create_diagram and a short title taken from the text. Then give me its url.

The text:

${text}`;
}
