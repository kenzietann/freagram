import { MCP_PROMPTS, MCP_TOOLS } from '@freagram/shared';
import request from 'supertest';
import { Diagram, DiagramVersion } from '../src/database/entities';
import { type KeyClient, createApiKey } from './support/api-key';
import { type Harness, type TestUser, createHarness } from './support/harness';
import { type McpTestClient, connectAgent, listen } from './support/mcp';
import {
  type FakeRenderer,
  RENDERER_TEST_TOKEN,
  TINY_PNG,
  startFakeRenderer,
} from './support/renderer';

const CODE = 'flowchart TD\n  Idea --> Build --> Ship\n';
const NEXT = 'flowchart TD\n  Idea --> Build --> Test --> Ship\n';

interface AgentDiagram {
  id: string;
  title: string;
  version: number;
  code?: string;
  url: string;
  folderId: string | null;
  role: string;
  validation?: { valid: boolean; error?: { line: number | null } } | null;
  note?: string;
}

interface ToolError {
  error: {
    code: string;
    message: string;
    hint?: string;
    currentVersion?: number;
    diagramError?: { line: number | null };
    retryAfterSeconds?: number;
  };
}

describe('MCP server (e2e, official MCP client)', () => {
  let h: Harness;
  let renderer: FakeRenderer;
  let url: string;
  let alice: TestUser;
  let mallory: TestUser;
  let key: KeyClient;
  let agent: McpTestClient;
  const agents: McpTestClient[] = [];

  beforeAll(async () => {
    renderer = await startFakeRenderer();
    h = await createHarness({
      RENDERER_URL: renderer.url,
      RENDERER_TOKEN: RENDERER_TEST_TOKEN,
    });
    url = await listen(h.testApp);
  });
  afterAll(async () => {
    await h.close();
    await renderer.close();
  });

  /** Connects an agent that is closed again after the test. */
  async function connect(apiKey: string): Promise<McpTestClient> {
    const connected = await connectAgent(url, apiKey);
    agents.push(connected);
    return connected;
  }

  beforeEach(async () => {
    await h.testApp.resetDatabase();
    renderer.reset();
    alice = await h.user('Alice');
    mallory = await h.user('Mallory');
    key = await createApiKey(h.testApp, alice, undefined, 'Claude Code');
    agent = await connect(key.key);
  });
  afterEach(async () => {
    await Promise.all(agents.splice(0).map((connected) => connected.close()));
  });

  const diagrams = () => h.testApp.dataSource.getRepository(Diagram);
  const versions = () => h.testApp.dataSource.getRepository(DiagramVersion);
  const raw = () => request(h.testApp.app.getHttpServer());
  const rpc = (method: string, params: object = {}) =>
    raw()
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method, params });

  async function create(
    using: McpTestClient = agent,
    args: Record<string, unknown> = {},
  ): Promise<AgentDiagram> {
    const created = await using.call<AgentDiagram>('create_diagram', {
      title: 'Release plan',
      code: CODE,
      ...args,
    });
    expect(created.isError).toBe(false);
    return created.data;
  }

  describe('the protocol', () => {
    it('introduces itself and explains how to work with versions', () => {
      expect(agent.client.getServerVersion()).toMatchObject({
        name: 'freagram',
        title: 'Freagram',
      });
      const instructions = agent.client.getInstructions() ?? '';
      expect(instructions).toContain('version');
      expect(instructions).toContain('update_diagram');
      expect(agent.client.getServerCapabilities()).toMatchObject({
        tools: expect.anything(),
        resources: expect.anything(),
      });
    });

    it('offers exactly the tools it promises, each one described', async () => {
      const { tools } = await agent.client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(
        MCP_TOOLS.map((tool) => tool.name),
      );
      for (const tool of tools) {
        const promised = MCP_TOOLS.find((info) => info.name === tool.name);
        expect([tool.name, tool.title]).toEqual([tool.name, promised?.title]);
        expect([tool.name, (tool.description ?? '').length > 30]).toEqual([
          tool.name,
          true,
        ]);
        expect(tool.inputSchema.type).toBe('object');
        expect([tool.name, tool.annotations?.destructiveHint]).toEqual([
          tool.name,
          promised?.destructive,
        ]);
        expect(tool.annotations?.openWorldHint).toBe(false);
        // A tool that only reads says so, and only those do.
        expect([tool.name, tool.annotations?.readOnlyHint]).toEqual([
          tool.name,
          promised?.scope === 'diagrams:read',
        ]);
      }
    });

    it('covers every tool the specification lists', () => {
      const names = MCP_TOOLS.map((tool) => tool.name as string);
      for (const required of [
        'list_diagrams',
        'search_diagrams',
        'get_diagram',
        'create_diagram',
        'update_diagram',
        'rename_diagram',
        'move_diagram',
        'delete_diagram',
        'list_folders',
        'create_folder',
        'validate_mermaid',
        'render_diagram',
        'get_diagram_history',
        'restore_version',
        'create_share_link',
      ]) {
        expect(names).toContain(required);
      }
    });

    it('offers exactly the prompts it promises', async () => {
      const { prompts } = await agent.client.listPrompts();
      expect(prompts.map((prompt) => prompt.name)).toEqual(
        MCP_PROMPTS.map((prompt) => prompt.name),
      );
      const visualize = prompts.find((p) => p.name === 'visualize_text');
      expect(visualize?.title).toBe('Visualize text');
      expect(visualize?.arguments).toEqual([
        expect.objectContaining({ name: 'text', required: true }),
      ]);
    });

    it('visualize_text: drafts several kinds, shows them, saves only the chosen one', async () => {
      const text =
        'Onboarding: sign up, confirm the email, pick a plan, invite the team.';
      const { messages } = await agent.client.getPrompt({
        name: 'visualize_text',
        arguments: { text },
      });
      expect(messages).toHaveLength(1);
      expect(messages[0].role).toBe('user');
      const content = messages[0].content as { type: string; text: string };
      expect(content.type).toBe('text');
      for (const words of [
        'flowchart',
        'mindmap',
        'timeline',
        'validate_mermaid',
        'render_diagram',
        'create_diagram',
        'Do not save anything before I have chosen',
      ]) {
        expect(content.text).toContain(words);
      }
      expect(content.text.endsWith(text)).toBe(true);
      // The prompt only instructs: nothing was drawn or saved.
      expect(await diagrams().count()).toBe(0);
    });

    it('offers visualize_text only to a credential that may save the result', async () => {
      const reader = await createApiKey(h.testApp, alice, ['diagrams:read']);
      const readOnly = await connect(reader.key);
      expect(readOnly.client.getServerCapabilities()?.prompts).toBeUndefined();
    });

    it('is stateless: any request stands on its own', async () => {
      // No initialize first, no session id — like a one-off curl.
      const response = await rpc('tools/list')
        .set('Authorization', `Bearer ${key.key}`)
        .expect(200);
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.headers['mcp-session-id']).toBeUndefined();
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body.result.tools).toHaveLength(MCP_TOOLS.length);
    });

    it.each(['get', 'delete'] as const)(
      'answers %s with 405: there is no stream and no session',
      async (method) => {
        const response = await raw()
          [method]('/mcp')
          .set('Authorization', `Bearer ${key.key}`)
          .expect(405);
        expect(response.headers['allow']).toBe('POST');
        expect(response.body.error.code).toBe(-32000);
      },
    );
  });

  describe('authentication', () => {
    it('requires a credential, and says where to sign in (RFC 9728)', async () => {
      const response = await rpc('tools/list').expect(401);
      expect(response.body.code).toBe('unauthenticated');
      expect(response.headers['www-authenticate']).toBe(
        'Bearer resource_metadata="http://localhost:4200/.well-known/oauth-protected-resource/mcp", scope="diagrams:read diagrams:write"',
      );
    });

    it('rejects an unknown or revoked key', async () => {
      const unknown = await rpc('tools/list')
        .set('Authorization', `Bearer fgAAAAAAAAAA_${'A'.repeat(43)}`)
        .expect(401);
      expect(unknown.body.code).toBe('invalid_api_key');
      expect(unknown.headers['www-authenticate']).toContain(
        'error="invalid_token"',
      );
      await expect(
        connectAgent(url, `fgAAAAAAAAAA_${'A'.repeat(43)}`),
      ).rejects.toThrow();

      await alice.delete(`/api/v1/api-keys/${key.id}`).expect(204);
      await rpc('tools/list')
        .set('Authorization', `Bearer ${key.key}`)
        .expect(401);
      // An agent that was connected is cut off at its next call.
      await expect(agent.call('list_diagrams')).rejects.toThrow();
    });

    it('is not for browser sessions', async () => {
      const response = await alice
        .post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' })
        .set('Accept', 'application/json, text/event-stream')
        .expect(403);
      expect(response.body.code).toBe('api_key_required');
    });

    it('offers a read-only key only the tools that read', async () => {
      const reader = await createApiKey(h.testApp, alice, ['diagrams:read']);
      const readOnly = await connect(reader.key);
      const { tools } = await readOnly.client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(
        MCP_TOOLS.filter((tool) => tool.scope === 'diagrams:read').map(
          (tool) => tool.name,
        ),
      );
      expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);

      // Asking for a tool it was not offered gets it nowhere.
      const before = await diagrams().count();
      const attempt = await readOnly.client
        .callTool({ name: 'create_diagram', arguments: { code: CODE } })
        .then(
          (result) => result.isError === true,
          () => true,
        );
      expect(attempt).toBe(true);
      expect(await diagrams().count()).toBe(before);
    });

    it('offers a key that may change diagrams no way to share them', async () => {
      const writer = await createApiKey(h.testApp, alice, ['diagrams:write']);
      const agent = await connect(writer.key);
      const { tools } = await agent.client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(
        MCP_TOOLS.filter((tool) => tool.scope !== 'diagrams:share').map(
          (tool) => tool.name,
        ),
      );
    });
  });

  describe('working with diagrams', () => {
    it('creates a diagram that the owner then sees', async () => {
      const created = await create();
      expect(created).toMatchObject({
        title: 'Release plan',
        version: 1,
        code: CODE,
        role: 'owner',
        folderId: null,
        validation: { valid: true },
      });
      expect(created.url).toBe(`http://localhost:4200/d/${created.id}`);

      const stored = await diagrams().findOneByOrFail({ id: created.id });
      expect(stored).toMatchObject({ ownerId: alice.id, code: CODE });
      // The owner's web session sees it like any other diagram.
      await alice.get(`/api/v1/diagrams/${created.id}`).expect(200);
    });

    it('signs its changes in the history as the key, via MCP', async () => {
      const created = await create();
      await agent.call('update_diagram', {
        id: created.id,
        code: NEXT,
        version: 1,
      });
      const history = await versions().find({
        where: { diagramId: created.id },
        order: { version: 'ASC' },
      });
      expect(
        history.map((entry) => [entry.version, entry.authorLabel, entry.via]),
      ).toEqual([
        [1, 'Claude Code (API)', 'mcp'],
        [2, 'Claude Code (API)', 'mcp'],
      ]);
    });

    it('reads a diagram with the version needed to change it', async () => {
      const created = await create();
      const read = await agent.call<AgentDiagram>('get_diagram', {
        id: created.id,
      });
      expect(read.data).toMatchObject({
        id: created.id,
        title: 'Release plan',
        code: CODE,
        version: 1,
        theme: 'default',
        layout: 'elk',
      });
    });

    it('updates the code when the version matches', async () => {
      const created = await create();
      const updated = await agent.call<AgentDiagram>('update_diagram', {
        id: created.id,
        code: NEXT,
        version: 1,
      });
      expect(updated.isError).toBe(false);
      expect(updated.data).toMatchObject({ version: 2, code: NEXT });
      expect((await diagrams().findOneByOrFail({ id: created.id })).code).toBe(
        NEXT,
      );
    });

    it('refuses a stale version and tells the agent how to recover', async () => {
      const created = await create();
      // Alice edits in the web app while the agent is thinking.
      await alice
        .patch(`/api/v1/diagrams/${created.id}`, {
          code: 'flowchart TD\n  Human --> Edit\n',
          version: 1,
        })
        .expect(200);

      const stale = await agent.call<ToolError>('update_diagram', {
        id: created.id,
        code: NEXT,
        version: 1,
      });
      expect(stale.isError).toBe(true);
      expect(stale.data.error).toMatchObject({
        code: 'version_conflict',
        currentVersion: 2,
      });
      expect(stale.data.error.hint).toContain('get_diagram');
      expect(stale.data.error.hint).toContain('version 2');
      // Alice's edit is intact.
      expect((await diagrams().findOneByOrFail({ id: created.id })).code).toBe(
        'flowchart TD\n  Human --> Edit\n',
      );

      // Doing what the hint says works.
      const fresh = await agent.call<AgentDiagram>('get_diagram', {
        id: created.id,
      });
      const retried = await agent.call<AgentDiagram>('update_diagram', {
        id: created.id,
        code: `${fresh.data.code}  Edit --> Agent\n`,
        version: fresh.data.version,
      });
      expect(retried.data.version).toBe(3);
    });

    it('saves code Mermaid cannot draw, and says that it cannot', async () => {
      renderer.answer = (call) =>
        call.path === '/validate'
          ? {
              status: 200,
              body: {
                valid: false,
                kind: 'flowchart',
                error: {
                  message: 'Unexpected token',
                  detail: null,
                  line: 2,
                  column: 4,
                },
              },
            }
          : { status: 500, body: {} };
      const created = await agent.call<AgentDiagram>('create_diagram', {
        code: 'flowchart TD\n  a -> -> b\n',
      });
      expect(created.isError).toBe(false);
      expect(created.data.validation).toEqual({
        valid: false,
        error: {
          message: 'Unexpected token',
          detail: null,
          line: 2,
          column: 4,
        },
      });
      expect(created.data.note).toContain('cannot draw');
      expect(await diagrams().countBy({ id: created.data.id })).toBe(1);
    });

    it('still saves when the renderer cannot be asked', async () => {
      renderer.answer = () => 'drop';
      const created = await agent.call<AgentDiagram>('create_diagram', {
        code: CODE,
      });
      expect(created.isError).toBe(false);
      expect(created.data.validation).toBeNull();
      expect(created.data.title).toBe('Untitled diagram');
    });

    it('renames without touching the code or its version', async () => {
      const created = await create();
      const renamed = await agent.call<AgentDiagram>('rename_diagram', {
        id: created.id,
        title: '  Release plan 2027  ',
      });
      expect(renamed.data).toMatchObject({
        title: 'Release plan 2027',
        version: 1,
      });
      expect(renamed.data).not.toHaveProperty('code');
    });

    it('organises diagrams into folders', async () => {
      const created = await create();
      const parent = (
        await agent.call<{ id: string; path: string }>('create_folder', {
          name: 'Plans',
        })
      ).data;
      const child = (
        await agent.call<{ id: string; path: string; parentId: string }>(
          'create_folder',
          { name: '2027', parent_id: parent.id },
        )
      ).data;
      expect(child).toMatchObject({
        path: 'Plans / 2027',
        parentId: parent.id,
      });

      const moved = await agent.call<AgentDiagram>('move_diagram', {
        id: created.id,
        folder_id: child.id,
      });
      expect(moved.data.folderId).toBe(child.id);

      const folders = (
        await agent.call<{
          folders: Array<{ path: string; diagramCount: number }>;
        }>('list_folders')
      ).data.folders;
      expect(
        folders.map((folder) => [folder.path, folder.diagramCount]),
      ).toEqual([
        ['Plans', 0],
        ['Plans / 2027', 1],
      ]);

      const inFolder = await agent.call<{ diagrams: AgentDiagram[] }>(
        'list_diagrams',
        { folder_id: child.id },
      );
      expect(inFolder.data.diagrams.map((item) => item.id)).toEqual([
        created.id,
      ]);
      const atRoot = await agent.call<{ total: number }>('list_diagrams', {
        folder_id: 'root',
      });
      expect(atRoot.data.total).toBe(0);

      const back = await agent.call<AgentDiagram>('move_diagram', {
        id: created.id,
        folder_id: null,
      });
      expect(back.data.folderId).toBeNull();
    });

    it("lists and searches without sending every diagram's code", async () => {
      await create(agent, { title: 'Alpha', code: 'flowchart TD\n  zebra\n' });
      await create(agent, { title: 'Beta', code: 'pie\n  "yak": 1\n' });

      const listed = await agent.call<{
        diagrams: Array<Record<string, unknown>>;
        total: number;
        hasMore: boolean;
      }>('list_diagrams', { sort: 'title', page_size: 1 });
      expect(listed.data).toMatchObject({ total: 2, hasMore: true });
      expect(listed.data.diagrams[0]).toMatchObject({
        title: 'Alpha',
        kind: 'flowchart',
      });
      expect(listed.data.diagrams[0]).not.toHaveProperty('code');
      expect(listed.data.diagrams[0]).not.toHaveProperty('excerpt');

      const found = await agent.call<{
        diagrams: Array<{ title: string; excerpt: string }>;
      }>('search_diagrams', { query: 'YAK' });
      expect(found.data.diagrams).toEqual([
        expect.objectContaining({
          title: 'Beta',
          excerpt: 'pie\n  "yak": 1\n',
        }),
      ]);
    });

    it('deletes to the trash, restores, and deletes for good only from there', async () => {
      const created = await create();

      const hasty = await agent.call<ToolError>('delete_diagram', {
        id: created.id,
        permanent: true,
      });
      expect(hasty.isError).toBe(true);
      expect(hasty.data.error.code).toBe('not_in_trash');
      expect(hasty.data.error.hint).toContain('trash');

      const trashed = await agent.call<{ deleted: string }>('delete_diagram', {
        id: created.id,
      });
      expect(trashed.data.deleted).toBe('moved to the trash');
      expect(
        (await agent.call<{ total: number }>('list_diagrams')).data.total,
      ).toBe(0);
      expect(
        (
          await agent.call<{ total: number }>('list_diagrams', {
            trashed: true,
          })
        ).data.total,
      ).toBe(1);

      const restored = await agent.call<AgentDiagram>('restore_diagram', {
        id: created.id,
      });
      expect(restored.isError).toBe(false);
      expect(
        (await agent.call<{ total: number }>('list_diagrams')).data.total,
      ).toBe(1);

      await agent.call('delete_diagram', { id: created.id });
      const gone = await agent.call<{ deleted: string }>('delete_diagram', {
        id: created.id,
        permanent: true,
      });
      expect(gone.data.deleted).toBe('permanently');
      expect(await diagrams().count({ withDeleted: true })).toBe(0);
    });

    it('reads the history and restores a version', async () => {
      const created = await create();
      await agent.call('update_diagram', {
        id: created.id,
        code: NEXT,
        version: 1,
      });

      const history = await agent.call<{
        versions: Array<{
          id: string;
          version: number;
          authorName: string;
          isCurrent: boolean;
        }>;
        total: number;
      }>('get_diagram_history', { id: created.id });
      expect(
        history.data.versions.map((entry) => [
          entry.version,
          entry.authorName,
          entry.isCurrent,
        ]),
      ).toEqual([
        [2, 'Claude Code (API)', true],
        [1, 'Claude Code (API)', false],
      ]);

      const first = history.data.versions[1];
      const old = await agent.call<{ code: string; version: number }>(
        'get_diagram_history',
        { id: created.id, version_id: first.id },
      );
      expect(old.data).toMatchObject({ code: CODE, version: 1 });

      const restored = await agent.call<AgentDiagram>('restore_version', {
        id: created.id,
        version_id: first.id,
      });
      expect(restored.data).toMatchObject({ code: CODE, version: 3 });
    });

    it('creates a share link that really opens the diagram', async () => {
      const created = await create();
      const before = Date.now();
      const link = await agent.call<{
        url: string;
        role: string;
        expiresAt: string;
        linkId: string;
      }>('create_share_link', { id: created.id, expires_in_hours: 2 });
      expect(link.data.role).toBe('viewer');
      expect(link.data.url).toMatch(
        /^http:\/\/localhost:4200\/s\/[A-Za-z0-9_-]{43}$/,
      );
      const lifetime = new Date(link.data.expiresAt).getTime() - before;
      expect(lifetime).toBeGreaterThan(2 * 3600_000 - 5000);
      expect(lifetime).toBeLessThan(2 * 3600_000 + 5000);

      const token = link.data.url.split('/s/')[1];
      const opened = await raw().get(`/api/v1/shared/${token}`).expect(200);
      expect(opened.body).toMatchObject({
        title: 'Release plan',
        role: 'viewer',
      });

      const editing = await agent.call<{ role: string; expiresAt: null }>(
        'create_share_link',
        { id: created.id, role: 'editor' },
      );
      expect(editing.data).toMatchObject({ role: 'editor', expiresAt: null });
    });
  });

  describe('validating and rendering', () => {
    it('validates code without saving anything', async () => {
      const result = await agent.call('validate_mermaid', { code: CODE });
      expect(result.data).toEqual({
        valid: true,
        kind: 'flowchart',
        diagramType: 'flowchart-v2',
      });
      expect(await diagrams().count()).toBe(0);
    });

    it('returns a stored diagram as an image the agent can look at', async () => {
      const created = await create(agent, { theme: 'forest', layout: 'dagre' });
      renderer.reset();
      const rendered = await agent.call('render_diagram', { id: created.id });
      expect(rendered.isError).toBe(false);
      expect(rendered.content[0]).toEqual({
        type: 'image',
        data: TINY_PNG.toString('base64'),
        mimeType: 'image/png',
      });
      expect(rendered.content[1].text).toMatch(/^PNG, \d+ × \d+ px/);
      // Drawn in the diagram's own theme and layout.
      expect(renderer.calls[0].body).toMatchObject({
        code: CODE,
        format: 'png',
        theme: 'forest',
        layout: 'dagre',
        scale: 2,
        background: 'solid',
      });
    });

    it('renders any Mermaid code, as SVG markup when asked', async () => {
      const rendered = await agent.call('render_diagram', {
        code: CODE,
        format: 'svg',
        theme: 'blueprint',
      });
      expect(rendered.isError).toBe(false);
      expect(rendered.content[0].type).toBe('text');
      expect(rendered.content[0].text).toContain('<svg');
      expect(rendered.content[0].text).toContain('data-theme="blueprint"');
    });

    it('wants exactly one of id and code', async () => {
      const created = await create();
      for (const args of [{}, { id: created.id, code: CODE }]) {
        const result = await agent.call<ToolError>('render_diagram', args);
        expect(result.isError).toBe(true);
        expect(result.data.error.code).toBe('invalid_arguments');
      }
    });

    it('reports where a diagram is broken instead of a picture', async () => {
      renderer.answer = () => ({
        status: 200,
        body: {
          ok: false,
          error: { message: 'Parse error', detail: null, line: 3, column: 2 },
        },
      });
      const result = await agent.call<ToolError>('render_diagram', {
        code: 'flowchart TD\n  a\n  b ->\n',
      });
      expect(result.isError).toBe(true);
      expect(result.data.error).toMatchObject({
        code: 'invalid_diagram',
        diagramError: { line: 3 },
      });
      expect(result.data.error.hint).toContain('validate_mermaid');
    });

    it('says "try again" when the renderer is at capacity', async () => {
      renderer.answer = () => ({
        status: 503,
        body: { statusCode: 503, code: 'renderer_busy', message: 'busy' },
      });
      const result = await agent.call<ToolError>('render_diagram', {
        code: CODE,
      });
      expect(result.isError).toBe(true);
      expect(result.data.error.code).toBe('renderer_busy');
      expect(result.data.error.hint).toContain('try again');
    });
  });

  describe('arguments', () => {
    it.each([
      ['an id that is not a UUID', 'get_diagram', { id: 'not-a-uuid' }],
      [
        'a missing version',
        'update_diagram',
        { id: '0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11', code: CODE },
      ],
      [
        'a title that is too long',
        'create_diagram',
        { code: CODE, title: 'x'.repeat(201) },
      ],
      [
        'code beyond 1 MB',
        'create_diagram',
        { code: 'x'.repeat(1024 * 1024 + 1) },
      ],
      ['an unknown theme', 'create_diagram', { code: CODE, theme: 'neon' }],
      ['a page size beyond the limit', 'list_diagrams', { page_size: 1000 }],
      ['an empty search', 'search_diagrams', { query: '   ' }],
      [
        'an absurd link lifetime',
        'create_share_link',
        { id: '0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11', expires_in_hours: -1 },
      ],
    ])('rejects %s', async (_label, tool, args) => {
      const rejected = await agent.client
        .callTool({ name: tool, arguments: args })
        .then(
          (result) => result.isError === true,
          () => true,
        );
      expect(rejected).toBe(true);
      expect(await diagrams().count()).toBe(0);
    });
  });

  describe('resources', () => {
    it("lists the user's diagrams as diagram:// resources", async () => {
      const created = await create();
      const { resources } = await agent.client.listResources();
      expect(resources).toEqual([
        {
          uri: `diagram://${created.id}`,
          name: 'Release plan',
          title: 'Release plan',
          description: 'Flowchart · version 1',
          mimeType: 'text/vnd.mermaid',
        },
      ]);
      const { resourceTemplates } = await agent.client.listResourceTemplates();
      expect(resourceTemplates.map((template) => template.uriTemplate)).toEqual(
        ['diagram://{id}'],
      );
    });

    it('reads a diagram resource as Mermaid source', async () => {
      const created = await create();
      const read = await agent.client.readResource({
        uri: `diagram://${created.id}`,
      });
      expect(read.contents).toEqual([
        {
          uri: `diagram://${created.id}`,
          mimeType: 'text/vnd.mermaid',
          text: CODE,
        },
      ]);
    });

    it('answers "not found" for anything that is not a readable diagram', async () => {
      for (const uri of [
        'diagram://0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11',
        'diagram://not-a-uuid',
      ]) {
        await expect(agent.client.readResource({ uri })).rejects.toThrow();
      }
    });
  });

  describe("another user's diagrams", () => {
    let secret: AgentDiagram;
    let intruder: McpTestClient;

    beforeEach(async () => {
      secret = await create(agent, {
        title: 'Confidential roadmap',
        code: 'flowchart TD\n  Plan["acquisition of Initech"] --> Sign\n',
      });
      const hers = await createApiKey(h.testApp, mallory);
      intruder = await connect(hers.key);
    });

    async function expectUntouched() {
      const stored = await diagrams().findOneOrFail({
        where: { id: secret.id },
        withDeleted: true,
      });
      expect(stored).toMatchObject({
        ownerId: alice.id,
        title: 'Confidential roadmap',
        version: 1,
        deletedAt: null,
      });
      expect(stored.code).toContain('Initech');
    }

    it('do not appear in lists, searches or resources', async () => {
      expect(
        (await intruder.call<{ total: number }>('list_diagrams')).data.total,
      ).toBe(0);
      for (const args of [
        { query: 'Initech' },
        { query: 'Confidential' },
        { query: 'Initech', shared: true },
      ]) {
        const found = await intruder.call<{ total: number }>(
          'search_diagrams',
          args,
        );
        expect(found.data.total).toBe(0);
      }
      expect((await intruder.client.listResources()).resources).toEqual([]);
    });

    it.each([
      ['read', 'get_diagram', {}],
      ['overwritten', 'update_diagram', { code: 'pie\n', version: 1 }],
      ['renamed', 'rename_diagram', { title: 'Pwned' }],
      ['moved', 'move_diagram', { folder_id: null }],
      ['deleted', 'delete_diagram', {}],
      ['deleted for good', 'delete_diagram', { permanent: true }],
      ['restored', 'restore_diagram', {}],
      ['rendered', 'render_diagram', {}],
      ['inspected through their history', 'get_diagram_history', {}],
      ['shared', 'create_share_link', { role: 'editor' }],
    ])('cannot be %s', async (_label, tool, args) => {
      const result = await intruder.call<ToolError>(tool, {
        id: secret.id,
        ...args,
      });
      expect(result.isError).toBe(true);
      expect(result.data.error.code).toBe('diagram_not_found');
      // Not a word of the diagram leaks through the error.
      expect(JSON.stringify(result.content)).not.toContain('Initech');
      expect(JSON.stringify(result.content)).not.toContain('Confidential');
      await expectUntouched();
      expect(renderer.calls.filter((call) => call.path === '/render')).toEqual(
        [],
      );
    });

    it('cannot be read as a resource, or restored to an old version', async () => {
      await expect(
        intruder.client.readResource({ uri: `diagram://${secret.id}` }),
      ).rejects.toThrow('Resource not found');

      const version = await versions().findOneByOrFail({
        diagramId: secret.id,
      });
      const result = await intruder.call<ToolError>('restore_version', {
        id: secret.id,
        version_id: version.id,
      });
      expect(result.data.error.code).toBe('diagram_not_found');
      const peek = await intruder.call<ToolError>('get_diagram_history', {
        id: secret.id,
        version_id: version.id,
      });
      expect(peek.data.error.code).toBe('diagram_not_found');
      await expectUntouched();
    });

    it("cannot be filed into, or from, the other user's folders", async () => {
      const folder = (
        await agent.call<{ id: string }>('create_folder', { name: 'Board' })
      ).data;
      const own = await create(intruder, { title: 'Mine' });

      const planted = await intruder.call<ToolError>('move_diagram', {
        id: own.id,
        folder_id: folder.id,
      });
      expect(planted.isError).toBe(true);
      const created = await intruder.call<ToolError>('create_diagram', {
        code: CODE,
        folder_id: folder.id,
      });
      expect(created.isError).toBe(true);
      const nested = await intruder.call<ToolError>('create_folder', {
        name: 'Implant',
        parent_id: folder.id,
      });
      expect(nested.isError).toBe(true);
      expect(
        (await intruder.call<{ folders: unknown[] }>('list_folders')).data
          .folders,
      ).toEqual([]);
      expect(await diagrams().countBy({ folderId: folder.id })).toBe(0);
    });

    it('can be read but not changed once shared for viewing', async () => {
      await alice
        .post(`/api/v1/diagrams/${secret.id}/collaborators`, {
          email: mallory.email,
          role: 'viewer',
        })
        .expect(201);

      const read = await intruder.call<AgentDiagram>('get_diagram', {
        id: secret.id,
      });
      expect(read.data).toMatchObject({ role: 'viewer', version: 1 });
      const shared = await intruder.call<{
        diagrams: Array<{ id: string; ownerName: string }>;
      }>('list_diagrams', { shared: true });
      expect(shared.data.diagrams).toEqual([
        expect.objectContaining({ id: secret.id, ownerName: 'Alice' }),
      ]);
      expect(
        (await intruder.call('render_diagram', { id: secret.id })).isError,
      ).toBe(false);

      for (const [tool, args] of [
        ['update_diagram', { code: 'pie\n', version: 1 }],
        ['rename_diagram', { title: 'Pwned' }],
        ['delete_diagram', {}],
        ['create_share_link', {}],
        ['get_diagram_history', {}],
      ] as const) {
        const result = await intruder.call<ToolError>(tool, {
          id: secret.id,
          ...args,
        });
        expect([tool, result.isError]).toEqual([tool, true]);
        expect([tool, result.data.error.code]).toEqual([
          tool,
          'insufficient_access',
        ]);
      }
      await expectUntouched();
    });
  });
});

describe('MCP render budget (e2e)', () => {
  let h: Harness;
  let renderer: FakeRenderer;
  const LIMIT = 2;

  beforeAll(async () => {
    renderer = await startFakeRenderer();
    h = await createHarness({
      RENDERER_URL: renderer.url,
      RATE_LIMIT_RENDER_PER_MINUTE: String(LIMIT),
    });
  });
  afterAll(async () => {
    await h.close();
    await renderer.close();
  });

  it('counts validating and rendering against the per-key render budget', async () => {
    await h.testApp.resetDatabase();
    const url = await listen(h.testApp);
    const alice = await h.user('Alice');
    const key = await createApiKey(h.testApp, alice);
    const agent = await connectAgent(url, key.key);
    try {
      expect(
        (await agent.call('validate_mermaid', { code: CODE })).isError,
      ).toBe(false);
      expect((await agent.call('render_diagram', { code: CODE })).isError).toBe(
        false,
      );
      const blocked = await agent.call<ToolError>('render_diagram', {
        code: CODE,
      });
      expect(blocked.isError).toBe(true);
      expect(blocked.data.error.code).toBe('rate_limited');
      expect(blocked.data.error.retryAfterSeconds).toBeGreaterThan(0);
      // Everything else carries on.
      expect((await agent.call('list_diagrams')).isError).toBe(false);
      expect(renderer.calls).toHaveLength(LIMIT);
    } finally {
      await agent.close();
    }
  });
});
