import { Injectable } from '@nestjs/common';
import {
  InjectThrottlerStorage,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import {
  McpServer,
  ResourceTemplate,
} from '@modelcontextprotocol/sdk/server/mcp.js';
import type {
  ShapeOutput,
  ZodRawShapeCompat,
} from '@modelcontextprotocol/sdk/server/zod-compat.js';
import {
  type CallToolResult,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import {
  DEFAULT_RENDER_SCALE,
  DIAGRAM_KIND_LABELS,
  DIAGRAM_LAYOUTS,
  DIAGRAM_SORT_FIELDS,
  DIAGRAM_THEMES,
  DIAGRAM_URI_TEMPLATE,
  type DiagramDto,
  type DiagramSummaryDto,
  type FolderDto,
  MAX_FOLDER_NAME_LENGTH,
  MAX_PAGE_SIZE,
  MAX_RENDER_SCALE,
  MAX_SHARE_LINK_LIFETIME_DAYS,
  MAX_TITLE_LENGTH,
  MCP_PROMPTS,
  MCP_SERVER_NAME,
  MCP_TOOLS,
  MERMAID_MIME_TYPE,
  MIN_RENDER_SCALE,
  type McpToolName,
  RENDER_BACKGROUNDS,
  RENDER_FORMATS,
  SHARE_ROLES,
  COMMENT_ANCHOR_TYPES,
  MAX_ANCHOR_LENGTH,
  MAX_COMMENT_LENGTH,
  diagramUri,
  isWithinDiagramLimit,
  visualizeTextPrompt,
} from '@freagram/shared';
import { z } from 'zod';
import type { ApiKeyPrincipal } from '../auth/principal';
import { AppConfig } from '../config/app-config';
import { CommentsService } from '../comments/comments.service';
import { DiagramsService } from '../diagrams/diagrams.service';
import { VersionsService } from '../diagrams/versions.service';
import { FoldersService } from '../folders/folders.service';
import { RenderService } from '../render/render.service';
import { SharingService } from '../sharing/sharing.service';
import { failure, isToolResult, json, toToolError } from './tool-result';

const ONE_MINUTE_MS = 60_000;
const HOUR_MS = 60 * 60 * 1000;
/** Resources listed by `resources/list`: the most recently edited diagrams. */
const LISTED_RESOURCES = 100;

const INSTRUCTIONS = `
Freagram stores diagrams written in Mermaid. You work with the diagrams of the person who connected you (with an API key, or by signing in), with their rights.

Drawing something new: when the person gives you text to turn into a diagram, and has not said what kind, offer a choice (the visualize_text prompt describes how). Draft a few different kinds, check each with validate_mermaid, show each with render_diagram, and save only the one they pick with create_diagram. Never save drafts.

Changing a diagram safely: every diagram has a "version" that increases each time its code changes. Read the diagram with get_diagram, then pass the version you read to update_diagram. If update_diagram answers with a version_conflict, somebody else edited the diagram in the meantime: read it again, re-apply your change to the new code, and retry. Nothing is ever overwritten silently, and every change you make is kept in the diagram's history under the name of your key.

update_diagram replaces the whole code, so always send the complete diagram, not a fragment.

Checking your work: create_diagram and update_diagram tell you whether Mermaid can draw what you saved ("validation"). Use validate_mermaid to check code without saving it, and render_diagram to look at the picture.

Deleting moves a diagram to the trash, from which restore_diagram brings it back for 30 days.

Comments: people leave comments on diagrams, often on one box or arrow. When asked to work through them, read them with list_comments, make the change, then reply with add_comment saying what you did and mark the thread done with resolve_comment. Your comments carry the person's name, so write them as their assistant would.
`.trim();

// --- Inputs, as the agent sees them --------------------------------------------------
const noNul = (value: string) => !value.includes('\u0000');

const diagramId = z.uuid().describe('The id of a diagram (a UUID).');
const code = z
  .string()
  .refine(isWithinDiagramLimit, 'Mermaid code can be at most 1 MB.')
  .refine(noNul, 'The code contains a NUL character.');
const title = z
  .string()
  .trim()
  .min(1)
  .max(MAX_TITLE_LENGTH)
  .refine(noNul, 'The title contains a NUL character.');
const page = z
  .number()
  .int()
  .min(1)
  .max(1_000_000)
  .optional()
  .describe('Which page of results, starting at 1. Default 1.');
const pageSize = z
  .number()
  .int()
  .min(1)
  .max(MAX_PAGE_SIZE)
  .optional()
  .describe(`Results per page, at most ${MAX_PAGE_SIZE}. Default 50.`);
const theme = z
  .enum(DIAGRAM_THEMES)
  .describe(
    'Colour theme. The Freagram themes are tidewater, blueprint, ember and graphite.',
  );
const layout = z
  .enum(DIAGRAM_LAYOUTS)
  .describe(
    'Layout engine for graph-like diagrams (flowcharts, class, state, ER…).',
  );

type Run<Shape extends ZodRawShapeCompat> = (
  args: ShapeOutput<Shape>,
) => Promise<unknown>;

/**
 * Builds the MCP server for one request.
 *
 * The server is stateless: every HTTP request gets a fresh one, bound to the
 * API key that request presented. Tools are thin: each calls the same service
 * method the REST API calls, so access rules, validation and history are
 * shared rather than re-implemented — an agent can do exactly what its key's
 * owner could do by hand, and nothing else.
 */
@Injectable()
export class McpServerFactory {
  constructor(
    private readonly config: AppConfig,
    private readonly diagrams: DiagramsService,
    private readonly versions: VersionsService,
    private readonly folders: FoldersService,
    private readonly sharing: SharingService,
    private readonly renders: RenderService,
    private readonly comments: CommentsService,
    @InjectThrottlerStorage() private readonly throttling: ThrottlerStorage,
  ) {}

  create(principal: ApiKeyPrincipal): McpServer {
    const server = new McpServer(
      { name: MCP_SERVER_NAME, title: 'Freagram', version: '1.0.0' },
      { instructions: INSTRUCTIONS },
    );
    this.registerTools(server, principal);
    this.registerPrompts(server, principal);
    if (principal.scopes.includes('diagrams:read')) {
      this.registerResources(server, principal);
    }
    return server;
  }

  // --- Prompts ---------------------------------------------------------------------
  /**
   * Ready-made requests the person can pick in their AI app. They only
   * instruct: the person's own AI does the thinking, with the tools above.
   */
  private registerPrompts(server: McpServer, principal: ApiKeyPrincipal): void {
    const offered = (name: string) => {
      const info = MCP_PROMPTS.find((candidate) => candidate.name === name);
      return info !== undefined && principal.scopes.includes(info.scope)
        ? info
        : null;
    };

    const visualize = offered('visualize_text');
    if (visualize) {
      server.registerPrompt(
        visualize.name,
        {
          title: visualize.title,
          description:
            'Turns a text into a diagram: draws it 3–4 different ways (flowchart, mindmap, timeline, the best fit), shows each, and saves only the one you choose.',
          argsSchema: {
            text: z
              .string()
              .min(1)
              .max(100_000)
              .describe(
                'The text to visualize: notes, an article, a process, a plan…',
              ),
          },
        },
        ({ text }) => ({
          description: visualize.summary,
          messages: [
            {
              role: 'user',
              content: { type: 'text', text: visualizeTextPrompt(text) },
            },
          ],
        }),
      );
    }
  }

  // --- Tools -----------------------------------------------------------------------
  private registerTools(server: McpServer, principal: ApiKeyPrincipal): void {
    /**
     * Registers one tool from the catalogue — unless the key lacks its scope,
     * in which case the agent is simply not offered it.
     */
    const tool = <Shape extends ZodRawShapeCompat>(
      name: McpToolName,
      options: {
        description: string;
        input: Shape;
        readOnly?: boolean;
        idempotent?: boolean;
      },
      run: Run<Shape>,
    ): void => {
      const info = MCP_TOOLS.find((candidate) => candidate.name === name);
      if (!info || !principal.scopes.includes(info.scope)) return;
      const handler = async (args: ShapeOutput<Shape>) => {
        try {
          const result = await run(args);
          return isToolResult(result) ? result : json(result);
        } catch (error) {
          return toToolError(error);
        }
      };
      server.registerTool(
        name,
        {
          title: info.title,
          description: options.description,
          inputSchema: options.input,
          annotations: {
            title: info.title,
            readOnlyHint: options.readOnly === true,
            destructiveHint: info.destructive,
            idempotentHint: options.idempotent === true,
            // Everything happens inside Freagram.
            openWorldHint: false,
          },
        },
        // The SDK types the callback through a conditional type on the input
        // shape, which TypeScript cannot resolve for a generic `Shape`. The
        // arguments really are `ShapeOutput<Shape>`: the SDK has parsed them
        // with `options.input` before calling.
        handler as never,
      );
    };

    tool(
      'list_diagrams',
      {
        description:
          "Lists diagrams, most recently edited first, without their code. By default the user's own diagrams; with shared=true the ones other people shared with them. Use get_diagram to read one.",
        input: {
          folder_id: z
            .union([z.literal('root'), z.uuid()])
            .optional()
            .describe(
              'Only diagrams in this folder (an id from list_folders), or "root" for diagrams in no folder.',
            ),
          shared: z
            .boolean()
            .optional()
            .describe(
              'List diagrams shared with the user instead of their own.',
            ),
          favorite: z.boolean().optional().describe('Only starred diagrams.'),
          trashed: z
            .boolean()
            .optional()
            .describe('List the trash instead of the live diagrams.'),
          sort: z.enum(DIAGRAM_SORT_FIELDS).optional(),
          order: z.enum(['asc', 'desc']).optional(),
          page,
          page_size: pageSize,
        },
        readOnly: true,
        idempotent: true,
      },
      async (args) =>
        this.page(
          await this.diagrams.list(principal, {
            folderId: args.folder_id,
            shared: args.shared,
            favorite: args.favorite,
            trashed: args.trashed,
            sort: args.sort,
            order: args.order,
            page: args.page,
            pageSize: args.page_size,
          }),
        ),
    );

    tool(
      'search_diagrams',
      {
        description:
          'Finds diagrams whose title or Mermaid code contains the given text (case-insensitive). Returns matches with an excerpt of their code.',
        input: {
          query: z
            .string()
            .trim()
            .min(1)
            .max(200)
            .refine(noNul)
            .describe('Text to look for in titles and in the Mermaid code.'),
          shared: z
            .boolean()
            .optional()
            .describe(
              'Search diagrams shared with the user instead of their own.',
            ),
          page,
          page_size: pageSize,
        },
        readOnly: true,
        idempotent: true,
      },
      async (args) =>
        this.page(
          await this.diagrams.list(principal, {
            search: args.query,
            shared: args.shared,
            page: args.page,
            pageSize: args.page_size,
          }),
          { excerpts: true },
        ),
    );

    tool(
      'get_diagram',
      {
        description:
          'Reads one diagram: its Mermaid code, its current version (needed for update_diagram), title, theme, layout and folder.',
        input: { id: diagramId },
        readOnly: true,
        idempotent: true,
      },
      async (args) => this.diagram(await this.diagrams.get(principal, args.id)),
    );

    tool(
      'create_diagram',
      {
        description:
          'Creates a diagram from Mermaid code and returns it, including whether Mermaid can draw it ("validation"), and its url. When the person is choosing between drafts, save only the one they chose.',
        input: {
          code: code.describe(
            'The complete Mermaid source, starting with a diagram keyword such as "flowchart TD" or "sequenceDiagram".',
          ),
          title: title.optional().describe('Defaults to "Untitled diagram".'),
          folder_id: z
            .uuid()
            .optional()
            .describe('A folder to file it in (an id from list_folders).'),
          theme: theme.optional(),
          layout: layout.optional(),
        },
      },
      async (args) => {
        const created = await this.diagrams.create(principal, {
          code: args.code,
          title: args.title,
          folderId: args.folder_id,
          theme: args.theme,
          layout: args.layout,
        });
        return this.withValidation(created);
      },
    );

    tool(
      'update_diagram',
      {
        description:
          'Replaces the whole Mermaid code of a diagram. Requires the version you read with get_diagram; if the diagram has changed since, nothing is written and you get a version_conflict telling you how to proceed. Returns the diagram with its new version and whether Mermaid can draw it.',
        input: {
          id: diagramId,
          code: code.describe(
            'The complete new Mermaid source (not a fragment or a diff).',
          ),
          version: z
            .number()
            .int()
            .min(1)
            .describe('The version of the diagram your change is based on.'),
        },
      },
      async (args) =>
        this.withValidation(
          await this.diagrams.update(principal, args.id, {
            code: args.code,
            version: args.version,
          }),
        ),
    );

    tool(
      'rename_diagram',
      {
        description:
          "Changes a diagram's title. The code and its version stay as they are.",
        input: { id: diagramId, title },
        idempotent: true,
      },
      async (args) =>
        this.diagram(
          await this.diagrams.update(principal, args.id, { title: args.title }),
          { code: false },
        ),
    );

    tool(
      'move_diagram',
      {
        description:
          "Files one of the user's own diagrams in a folder, or at the top level.",
        input: {
          id: diagramId,
          folder_id: z
            .uuid()
            .nullable()
            .describe(
              'The folder to move it to (an id from list_folders), or null for the top level.',
            ),
        },
        idempotent: true,
      },
      async (args) =>
        this.diagram(
          await this.diagrams.update(principal, args.id, {
            folderId: args.folder_id,
          }),
          { code: false },
        ),
    );

    tool(
      'delete_diagram',
      {
        description:
          'Moves a diagram to the trash, where restore_diagram can bring it back for 30 days. With permanent=true, a diagram that is already in the trash is deleted for good, with its history.',
        input: {
          id: diagramId,
          permanent: z
            .boolean()
            .optional()
            .describe('Delete a trashed diagram irreversibly. Default false.'),
        },
        idempotent: true,
      },
      async (args) => {
        if (args.permanent) {
          await this.diagrams.deletePermanently(principal, args.id);
          return { id: args.id, deleted: 'permanently' };
        }
        await this.diagrams.trash(principal, args.id);
        return {
          id: args.id,
          deleted: 'moved to the trash',
          note: 'restore_diagram brings it back within 30 days.',
        };
      },
    );

    tool(
      'restore_diagram',
      {
        description: 'Takes a diagram back out of the trash.',
        input: { id: diagramId },
        idempotent: true,
      },
      async (args) =>
        this.diagram(await this.diagrams.restore(principal, args.id), {
          code: false,
        }),
    );

    tool(
      'list_folders',
      {
        description:
          'Lists the user\'s folders. Folders nest: "path" gives each folder\'s full path, "parentId" its parent.',
        input: {},
        readOnly: true,
        idempotent: true,
      },
      async () => {
        const folders = await this.folders.list(principal.userId);
        return {
          // By path, so that a folder is followed by what is inside it.
          folders: folders
            .map((folder) => this.folder(folder, folders))
            .sort((a, b) =>
              a.path.localeCompare(b.path, 'en', { sensitivity: 'base' }),
            ),
        };
      },
    );

    tool(
      'create_folder',
      {
        description:
          'Creates a folder, at the top level or inside another folder.',
        input: {
          name: z
            .string()
            .trim()
            .min(1)
            .max(MAX_FOLDER_NAME_LENGTH)
            .refine(noNul, 'The name contains a NUL character.'),
          parent_id: z
            .uuid()
            .optional()
            .describe('The folder to create it in (an id from list_folders).'),
        },
      },
      async (args) => {
        const created = await this.folders.create(principal.userId, {
          name: args.name,
          parentId: args.parent_id,
        });
        const folders = await this.folders.list(principal.userId);
        return this.folder(created, folders);
      },
    );

    tool(
      'validate_mermaid',
      {
        description:
          'Checks Mermaid code without saving it. Answers valid=true, or the message and the line and column of the first error. Use it on drafts before showing or saving them.',
        input: { code: code.describe('The complete Mermaid source to check.') },
        readOnly: true,
        idempotent: true,
      },
      async (args) => {
        const limited = await this.renderBudget(principal);
        if (limited) return limited;
        return this.renders.validate(args.code);
      },
    );

    tool(
      'render_diagram',
      {
        description:
          'Draws a diagram and returns the picture: a stored diagram (id) or any Mermaid code (code) — give exactly one of the two. Nothing is saved, so it is also the way to show the person drafts to choose from. PNG comes back as an image you can look at and show; SVG as markup.',
        input: {
          id: diagramId.optional().describe('A stored diagram to draw.'),
          code: code
            .optional()
            .describe('Mermaid source to draw, instead of a stored diagram.'),
          format: z
            .enum(RENDER_FORMATS)
            .optional()
            .describe('png (default) or svg.'),
          theme: theme
            .optional()
            .describe("Defaults to the stored diagram's own theme."),
          layout: layout.optional(),
          scale: z
            .number()
            .min(MIN_RENDER_SCALE)
            .max(MAX_RENDER_SCALE)
            .optional()
            .describe(
              `PNG pixel density, ${MIN_RENDER_SCALE}–${MAX_RENDER_SCALE}. Default ${DEFAULT_RENDER_SCALE}.`,
            ),
          background: z
            .enum(RENDER_BACKGROUNDS)
            .optional()
            .describe(
              "solid (the theme's surface colour, default) or transparent.",
            ),
        },
        readOnly: true,
        idempotent: true,
      },
      async (args): Promise<CallToolResult> => {
        if ((args.id === undefined) === (args.code === undefined)) {
          return failure(
            'invalid_arguments',
            'Give exactly one of "id" (a stored diagram) and "code" (Mermaid source).',
          );
        }
        const limited = await this.renderBudget(principal);
        if (limited) return limited;

        const options = {
          format: args.format ?? 'png',
          theme: args.theme,
          layout: args.layout,
          scale: args.scale,
          background: args.background,
        };
        const image =
          args.id !== undefined
            ? (await this.renders.renderDiagram(principal, args.id, options))
                .image
            : await this.renders.renderCode(
                principal,
                args.code as string,
                options,
              );

        const size = `${image.width} × ${image.height} px`;
        if (image.mimeType === 'image/png') {
          return {
            content: [
              {
                type: 'image',
                data: image.bytes.toString('base64'),
                mimeType: 'image/png',
              },
              { type: 'text', text: `PNG, ${size} (scale ${image.scale}).` },
            ],
          };
        }
        return {
          content: [
            { type: 'text', text: image.bytes.toString('utf8') },
            { type: 'text', text: `SVG, ${size}.` },
          ],
        };
      },
    );

    tool(
      'get_diagram_history',
      {
        description:
          "Lists a diagram's versions, newest first, with who made each one. With version_id, returns that one version including its Mermaid code.",
        input: {
          id: diagramId,
          version_id: z
            .uuid()
            .optional()
            .describe('The "id" of a history entry, to read its code.'),
          page,
          page_size: pageSize,
        },
        readOnly: true,
        idempotent: true,
      },
      async (args) => {
        if (args.version_id) {
          return this.versions.get(principal, args.id, args.version_id);
        }
        const result = await this.versions.list(
          principal,
          args.id,
          args.page,
          args.page_size,
        );
        return {
          versions: result.items,
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          hasMore: result.page * result.pageSize < result.total,
        };
      },
    );

    tool(
      'restore_version',
      {
        description:
          'Makes a past version of a diagram the current one. Nothing is lost: the restored state is added to the history as a new version.',
        input: {
          id: diagramId,
          version_id: z
            .uuid()
            .describe(
              'The "id" of the history entry to restore (from get_diagram_history).',
            ),
        },
      },
      async (args) =>
        this.diagram(
          await this.diagrams.restoreVersion(
            principal,
            args.id,
            args.version_id,
          ),
        ),
    );

    tool(
      'create_share_link',
      {
        description:
          'Creates a link that shows one of the user\'s own diagrams to anyone who has it, without an account. With role "editor", people who sign in can also edit through it. The link is a secret: only give it to whoever should see the diagram.',
        input: {
          id: diagramId,
          role: z
            .enum(SHARE_ROLES)
            .optional()
            .describe(
              'viewer (default): look only. commenter: signed-in holders may also comment. editor: signed-in holders may edit.',
            ),
          expires_in_hours: z
            .number()
            .positive()
            .max(MAX_SHARE_LINK_LIFETIME_DAYS * 24)
            .optional()
            .describe(
              'Make the link stop working after this many hours. Omit for a link that works until it is revoked.',
            ),
        },
      },
      async (args) => {
        const link = await this.sharing.createLink(principal, args.id, {
          role: args.role ?? 'viewer',
          expiresAt:
            args.expires_in_hours === undefined
              ? null
              : new Date(
                  Date.now() + args.expires_in_hours * HOUR_MS,
                ).toISOString(),
        });
        return {
          url: link.url,
          role: link.role,
          expiresAt: link.expiresAt,
          linkId: link.id,
        };
      },
    );

    const commentText = z
      .string()
      .trim()
      .min(1)
      .max(MAX_COMMENT_LENGTH)
      .refine(noNul, 'The text contains a NUL character.')
      .describe('What to say, as plain text.');
    const threadId = z
      .uuid()
      .describe('The id of a comment thread, from list_comments.');

    tool(
      'list_comments',
      {
        description:
          'Lists the comment threads on a diagram, oldest first: who said what, which part of the drawing each is about (anchor: the Mermaid id of a node, edge, subgraph or participant, and the text it showed; null for the whole diagram), and whether it is resolved.',
        input: {
          id: diagramId,
          resolved: z
            .boolean()
            .optional()
            .describe(
              'Only resolved threads (true) or only open ones (false). Omit for all.',
            ),
        },
        readOnly: true,
        idempotent: true,
      },
      async (args) => {
        const threads = await this.comments.list(principal, args.id);
        return {
          threads: threads.filter(
            (thread) =>
              args.resolved === undefined ||
              (thread.resolvedAt !== null) === args.resolved,
          ),
        };
      },
    );

    tool(
      'add_comment',
      {
        description:
          "Adds a comment to a diagram the user can comment on. With thread_id it replies to that thread (and opens it again if it was resolved); otherwise it starts a new thread, on the whole diagram or, with anchor_id, on one part of the drawing. Comments are signed with the user's name and seen by everyone who can open the diagram.",
        input: {
          id: diagramId,
          text: commentText,
          thread_id: threadId.optional(),
          anchor_type: z
            .enum(COMMENT_ANCHOR_TYPES)
            .optional()
            .describe(
              'What anchor_id names: node, edge or group (subgraph) in a flowchart; participant, message or note in a sequence diagram; node (entity), edge (relationship) or attribute (`ENTITY:0`, its first attribute) in an ER diagram. Default node.',
            ),
          anchor_id: z
            .string()
            .min(1)
            .max(MAX_ANCHOR_LENGTH)
            .refine(noNul, 'The id contains a NUL character.')
            .optional()
            .describe(
              'The Mermaid id of the part to comment on, such as a node id. Only for a new thread.',
            ),
          anchor_label: z
            .string()
            .max(MAX_ANCHOR_LENGTH)
            .refine(noNul, 'The text contains a NUL character.')
            .optional()
            .describe("The text the part shows, such as a node's label."),
        },
      },
      async (args) =>
        args.thread_id
          ? this.comments.reply(principal, args.id, args.thread_id, {
              body: args.text,
            })
          : this.comments.create(principal, args.id, {
              body: args.text,
              anchor: args.anchor_id
                ? {
                    type: args.anchor_type ?? 'node',
                    id: args.anchor_id,
                    label: args.anchor_label ?? args.anchor_id,
                  }
                : null,
            }),
    );

    tool(
      'resolve_comment',
      {
        description:
          'Marks a comment thread as resolved, for example once what it asked for is done; with resolved=false, opens it again.',
        input: {
          id: diagramId,
          thread_id: threadId,
          resolved: z
            .boolean()
            .optional()
            .describe('false opens the thread again. Default true.'),
        },
        idempotent: true,
      },
      async (args) =>
        this.comments.resolve(
          principal,
          args.id,
          args.thread_id,
          args.resolved ?? true,
        ),
    );
  }

  // --- Resources -----------------------------------------------------------------
  /** `diagram://<id>`: a diagram's Mermaid code, for clients that attach resources. */
  private registerResources(
    server: McpServer,
    principal: ApiKeyPrincipal,
  ): void {
    server.registerResource(
      'diagram',
      new ResourceTemplate(DIAGRAM_URI_TEMPLATE, {
        list: async () => {
          const { items } = await this.diagrams.list(principal, {
            pageSize: LISTED_RESOURCES,
          });
          return {
            resources: items.map((item) => ({
              uri: diagramUri(item.id),
              name: item.title,
              title: item.title,
              description: `${DIAGRAM_KIND_LABELS[item.kind]} · version ${item.version}`,
              mimeType: MERMAID_MIME_TYPE,
            })),
          };
        },
      }),
      {
        title: 'Diagram',
        description: 'The Mermaid source of a diagram.',
        mimeType: MERMAID_MIME_TYPE,
      },
      async (uri, variables) => {
        const id = String(variables['id'] ?? '');
        if (!z.uuid().safeParse(id).success) {
          throw new McpError(ErrorCode.InvalidParams, 'Not a diagram URI', {
            uri: uri.href,
          });
        }
        try {
          const diagram = await this.diagrams.get(principal, id);
          return {
            contents: [
              {
                uri: uri.href,
                mimeType: MERMAID_MIME_TYPE,
                text: diagram.code,
              },
            ],
          };
        } catch {
          // Not found and not shared look the same, here as everywhere.
          throw new McpError(-32002, 'Resource not found', { uri: uri.href });
        }
      },
    );
  }

  // --- Shaping answers -------------------------------------------------------------
  private url(id: string): string {
    return `${this.config.appUrl}/d/${id}`;
  }

  private summary(
    item: DiagramSummaryDto,
    options: { excerpt?: boolean } = {},
  ) {
    return {
      id: item.id,
      title: item.title,
      kind: item.kind,
      version: item.version,
      updatedAt: item.updatedAt,
      folderId: item.folderId,
      role: item.role,
      ...(item.role !== 'owner' && { ownerName: item.ownerName }),
      ...(item.deletedAt && { deletedAt: item.deletedAt }),
      ...(options.excerpt && { excerpt: item.excerpt }),
      url: this.url(item.id),
    };
  }

  private diagram(diagram: DiagramDto, options: { code?: boolean } = {}) {
    return {
      ...this.summary(diagram),
      theme: diagram.theme,
      layout: diagram.layout,
      ...(options.code !== false && { code: diagram.code }),
    };
  }

  private page(
    result: {
      items: DiagramSummaryDto[];
      total: number;
      page: number;
      pageSize: number;
    },
    options: { excerpts?: boolean } = {},
  ) {
    return {
      diagrams: result.items.map((item) =>
        this.summary(item, { excerpt: options.excerpts }),
      ),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      hasMore: result.page * result.pageSize < result.total,
    };
  }

  private folder(folder: FolderDto, all: FolderDto[]) {
    const byId = new Map(all.map((item) => [item.id, item]));
    const names: string[] = [];
    for (
      let current: FolderDto | undefined = folder;
      current && names.length < 64;
      current = current.parentId ? byId.get(current.parentId) : undefined
    ) {
      names.unshift(current.name);
    }
    return {
      id: folder.id,
      name: folder.name,
      path: names.join(' / '),
      parentId: folder.parentId,
      diagramCount: folder.diagramCount,
    };
  }

  /**
   * The saved diagram, plus whether Mermaid can draw it. A diagram is saved
   * either way (people save half-finished diagrams too); the agent should
   * know when what it wrote does not work. If the renderer cannot be asked
   * right now, the answer simply says so.
   */
  private async withValidation(diagram: DiagramDto) {
    const shaped = this.diagram(diagram);
    try {
      const result = await this.renders.validate(diagram.code);
      if (result.valid) return { ...shaped, validation: { valid: true } };
      return {
        ...shaped,
        validation: { valid: false, error: result.error },
        note: 'Saved, but Mermaid cannot draw this code. Fix the error and call update_diagram again.',
      };
    } catch {
      return {
        ...shaped,
        validation: null,
        note: 'Saved. It could not be checked right now; validate_mermaid can check it later.',
      };
    }
  }

  /**
   * Drawing costs real CPU: validating and rendering through MCP count
   * against the same per-minute budget as the REST endpoints, per key.
   */
  private async renderBudget(
    principal: ApiKeyPrincipal,
  ): Promise<CallToolResult | null> {
    const limit = this.config.rateLimit.renderPerMinute;
    const usage = await this.throttling.increment(
      `render:key:${principal.apiKeyId}`,
      ONE_MINUTE_MS,
      limit,
      0,
      'render',
    );
    if (usage.totalHits <= limit) return null;
    return failure(
      'rate_limited',
      'Too many diagrams validated or rendered in the last minute.',
      {
        retryAfterSeconds: Math.max(1, Math.ceil(usage.timeToExpire)),
        hint: 'Wait before calling validate_mermaid or render_diagram again.',
      },
    );
  }
}
