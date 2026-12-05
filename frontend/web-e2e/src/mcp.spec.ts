import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import { drawing, expectSaved, setSource, source } from './support/editor';
import { APP_URL } from './support/environment';

const CODE = 'flowchart TD\n    agent[Drawn by an agent] --> done[Done]\n';

interface AgentDiagram {
  id: string;
  title: string;
  version: number;
  code: string;
  url: string;
}

/** What a tool answered, parsed (tools answer in JSON). */
async function call<T>(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<{ isError: boolean; data: T }> {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as Array<{ type: string; text?: string }>;
  const text = content.find((block) => block.type === 'text')?.text ?? 'null';
  return { isError: result.isError === true, data: JSON.parse(text) as T };
}

/** Connects the official MCP client the way the page tells agents to. */
async function connectAgent(url: string, key: string): Promise<Client> {
  const client = new Client({ name: 'freagram-e2e', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { Authorization: `Bearer ${key}` } },
    }),
  );
  return client;
}

/** Follows the "Connect an AI agent" page: returns the address and a new key. */
async function setUpAgent(page: Page): Promise<{ url: string; key: string }> {
  await page.getByRole('link', { name: 'Connect an agent' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Connect an AI agent' }),
  ).toBeVisible();

  const url = (await page.locator('#mcp-url').textContent()) ?? '';
  expect(url).toBe(`${APP_URL}/mcp`);

  // Before there is a key, the command has a placeholder in it.
  const command = page.locator('.snippet__code');
  await expect(command).toHaveText(
    `claude mcp add --transport http freagram ${url} --header "Authorization: Bearer YOUR_API_KEY"`,
  );

  // Sharing is a scope of its own; this agent gets it.
  await page.locator('#connect-key-access').selectOption('share');
  await page.getByRole('button', { name: 'Create key' }).click();
  const created = page.locator('.created');
  await expect(created).toContainText('“Claude Code” is filled in below');
  const key = (await created.locator('.copy-row__value').textContent()) ?? '';
  expect(key).toMatch(/^fg[A-Za-z0-9]{10}_[A-Za-z0-9_-]{43}$/);

  // The copy-paste command now is the real thing.
  await expect(command).toHaveText(
    `claude mcp add --transport http freagram ${url} --header "Authorization: Bearer ${key}"`,
  );
  return { url, key };
}

test.describe('connecting an AI agent', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity('Ada Lovelace'));
  });

  test('API key → MCP tool call: an agent draws and edits, the owner sees it', async ({
    page,
  }) => {
    const { url, key } = await setUpAgent(page);
    const agent = await connectAgent(url, key);
    try {
      // The agent finds the tools it was promised…
      const { tools } = await agent.listTools();
      const names = tools.map((tool) => tool.name);
      for (const name of [
        'list_diagrams',
        'get_diagram',
        'create_diagram',
        'update_diagram',
        'render_diagram',
        'create_share_link',
      ]) {
        expect(names).toContain(name);
      }

      // …creates a diagram…
      const created = await call<AgentDiagram>(agent, 'create_diagram', {
        title: 'Agent sketch',
        code: CODE,
      });
      expect(created.isError).toBe(false);
      expect(created.data).toMatchObject({ title: 'Agent sketch', version: 1 });
      expect(created.data.url).toBe(`${APP_URL}/d/${created.data.id}`);

      // …which its owner opens in the web app.
      await page.goto(created.data.url);
      await expect(drawing(page)).toContainText('Drawn by an agent');
      await expect(page.getByLabel('Diagram title')).toHaveValue(
        'Agent sketch',
      );

      // The owner edits it; the agent's stale version is refused, not applied.
      await setSource(page, CODE.replace('Done', 'Reviewed by Ada'));
      await expect(drawing(page)).toContainText('Reviewed by Ada');
      await expectSaved(page);

      const stale = await call<{
        error: { code: string; currentVersion: number; hint: string };
      }>(agent, 'update_diagram', {
        id: created.data.id,
        code: 'flowchart TD\n    lost[Would overwrite Ada]\n',
        version: 1,
      });
      expect(stale.isError).toBe(true);
      expect(stale.data.error.code).toBe('version_conflict');
      expect(stale.data.error.hint).toContain('get_diagram');

      // Doing what the error says: read again, re-apply, retry.
      const fresh = await call<AgentDiagram>(agent, 'get_diagram', {
        id: created.data.id,
      });
      expect(fresh.data.code).toContain('Reviewed by Ada');
      const updated = await call<AgentDiagram>(agent, 'update_diagram', {
        id: created.data.id,
        code: `${fresh.data.code}    done --> shipped[Shipped by the agent]\n`,
        version: fresh.data.version,
      });
      expect(updated.isError).toBe(false);

      await page.reload();
      await expect(drawing(page)).toContainText('Shipped by the agent');
      await expect(drawing(page)).toContainText('Reviewed by Ada');
      await expect(source(page)).toContainText('Shipped by the agent');

      // Who did what is in the history.
      await page.getByRole('button', { name: 'Version history' }).click();
      const entries = page.locator('fg-history-panel').getByRole('listitem');
      await expect(entries.nth(0)).toContainText('Claude Code (API)');
      await expect(entries.nth(1)).toContainText('Ada Lovelace');

      // The agent sees what the owner has, too.
      const listed = await call<{ diagrams: Array<{ title: string }> }>(
        agent,
        'list_diagrams',
      );
      expect(listed.data.diagrams.map((item) => item.title)).toEqual([
        'Agent sketch',
      ]);
      const resources = await agent.listResources();
      expect(resources.resources.map((resource) => resource.uri)).toEqual([
        `diagram://${created.data.id}`,
      ]);
    } finally {
      await agent.close();
    }
  });

  test('an agent can share a diagram; the link works for anyone', async ({
    page,
    browser,
  }) => {
    const { url, key } = await setUpAgent(page);
    const agent = await connectAgent(url, key);
    try {
      const created = await call<AgentDiagram>(agent, 'create_diagram', {
        title: 'Shared by an agent',
        code: CODE,
      });
      const link = await call<{ url: string; role: string }>(
        agent,
        'create_share_link',
        { id: created.data.id },
      );
      expect(link.data.role).toBe('viewer');

      const visitor = await browser.newContext({ baseURL: APP_URL });
      const visitorPage = await visitor.newPage();
      await visitorPage.goto(link.data.url);
      await expect(drawing(visitorPage)).toContainText('Drawn by an agent');
      await visitor.close();

      // The owner sees the link the agent made, and can revoke it.
      await page.goto(created.data.url);
      await page.getByRole('button', { name: 'Share', exact: true }).click();
      await expect(
        page.getByRole('textbox', { name: 'Can view link' }),
      ).toHaveValue(link.data.url);
    } finally {
      await agent.close();
    }
  });

  test('revoking the key cuts the agent off', async ({ page }) => {
    const { url, key } = await setUpAgent(page);
    const agent = await connectAgent(url, key);
    try {
      expect((await call(agent, 'list_diagrams')).isError).toBe(false);

      await page.goto('/settings/api-keys');
      await page
        .getByRole('button', { name: 'Revoke the key Claude Code' })
        .click();
      await page
        .getByRole('alertdialog', { name: 'Revoke “Claude Code”?' })
        .getByRole('button', { name: 'Revoke key' })
        .click();
      await expect(page.getByText('“Claude Code” revoked')).toBeVisible();

      await expect(call(agent, 'list_diagrams')).rejects.toThrow();
      await expect(connectAgent(url, key)).rejects.toThrow();
    } finally {
      await agent.close().catch(() => undefined);
    }
  });

  test('the page lists the tools and offers setup for other clients', async ({
    page,
  }) => {
    await page.getByRole('link', { name: 'Connect an agent' }).click();

    await page.getByRole('tab', { name: 'Cursor' }).click();
    const panel = page.getByRole('tabpanel');
    await expect(panel).toContainText('~/.cursor/mcp.json');
    const cursor = JSON.parse(
      (await panel.locator('.snippet__code').textContent()) ?? '',
    );
    expect(cursor.mcpServers.freagram.url).toBe(`${APP_URL}/mcp`);

    // Arrow keys move through the tabs.
    await page.getByRole('tab', { name: 'Cursor' }).press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'VS Code' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'VS Code' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(panel).toContainText('.vscode/mcp.json');

    const tools = page.locator('.tool-list code');
    await expect(tools).toHaveCount(19);
    await expect(tools.filter({ hasText: 'add_comment' })).toHaveCount(1);
    await expect(tools.filter({ hasText: 'render_diagram' })).toHaveCount(1);
  });
});
