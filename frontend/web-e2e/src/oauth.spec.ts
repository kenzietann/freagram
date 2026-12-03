import { createHash, randomBytes } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  type APIRequestContext,
  type Page,
  expect,
  test,
} from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import { APP_URL } from './support/environment';

/** Where the AI app waits for the answer: a loopback address, as desktop apps use. */
const CALLBACK = 'http://127.0.0.1:47123/callback';
const VERIFIER = randomBytes(32).toString('base64url');
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

/** Registers an app the way claude.ai does when it has no metadata document. */
async function registerApp(
  request: APIRequestContext,
  name: string,
): Promise<string> {
  const response = await request.post('/api/oauth/register', {
    data: {
      client_name: name,
      redirect_uris: [CALLBACK],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { client_id: string }).client_id;
}

function authorizeUrl(clientId: string, scope = 'diagrams:read'): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: CALLBACK,
    scope,
    state: 'e2e-state',
    code_challenge: CHALLENGE,
    code_challenge_method: 'S256',
    resource: `${APP_URL}/mcp`,
  });
  return `/oauth/authorize?${params}`;
}

/** Catches the browser on its way back to the app; returns that address. */
async function answerFrom(page: Page, click: () => Promise<void>) {
  await page.route(`${CALLBACK}**`, (route) =>
    route.fulfill({ status: 200, body: 'back in the app' }),
  );
  await click();
  await page.waitForURL(`${CALLBACK}**`);
  return new URL(page.url());
}

test.describe('connecting an AI app by signing in (OAuth)', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity('Ada Lovelace'));
  });

  test('the person approves; the app gets tokens and uses the MCP server', async ({
    page,
    request,
  }) => {
    // Apps find the server by the documents the web address serves.
    const metadata = await request.get(
      '/.well-known/oauth-protected-resource/mcp',
    );
    expect(metadata.ok()).toBe(true);
    expect(await metadata.json()).toMatchObject({
      resource: `${APP_URL}/mcp`,
      authorization_servers: [APP_URL],
    });
    const server = await request.get('/.well-known/oauth-authorization-server');
    expect(await server.json()).toMatchObject({
      authorization_endpoint: `${APP_URL}/oauth/authorize`,
    });

    const clientId = await registerApp(request, 'Test Assistant');
    await page.goto(authorizeUrl(clientId, 'diagrams:read diagrams:write'));

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Connect Test Assistant to Freagram?',
      }),
    ).toBeVisible();
    await expect(page.getByTestId('redirect-host')).toHaveText(
      '127.0.0.1:47123',
    );
    await expect(
      page.getByText('Freagram has not checked this app'),
    ).toBeVisible();

    // What the app asked for is ticked; reading always stays.
    const read = page.getByRole('checkbox', { name: /Read diagrams/ });
    const write = page.getByRole('checkbox', {
      name: /Create and change diagrams/,
    });
    const share = page.getByRole('checkbox', { name: /Share diagrams/ });
    await expect(read).toBeChecked();
    await expect(read).toBeDisabled();
    await expect(write).toBeChecked();
    await expect(share).not.toBeChecked();
    // The person takes writing away again.
    await write.uncheck();

    const back = await answerFrom(page, () =>
      page.getByRole('button', { name: 'Connect', exact: true }).click(),
    );
    expect(back.searchParams.get('state')).toBe('e2e-state');
    expect(back.searchParams.get('iss')).toBe(APP_URL);
    const code = back.searchParams.get('code');
    expect(code).toBeTruthy();

    // The app, from its own server, trades the code for tokens.
    const token = await request.post('/api/oauth/token', {
      form: {
        grant_type: 'authorization_code',
        code: code ?? '',
        redirect_uri: CALLBACK,
        client_id: clientId,
        code_verifier: VERIFIER,
        resource: `${APP_URL}/mcp`,
      },
    });
    expect(token.status()).toBe(200);
    const tokens = (await token.json()) as {
      access_token: string;
      refresh_token: string;
      scope: string;
    };
    expect(tokens.access_token).toMatch(/^fgat_/);
    expect(tokens.refresh_token).toMatch(/^fgrt_/);
    expect(tokens.scope).toBe('diagrams:read');

    const client = new Client({ name: 'freagram-e2e', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${APP_URL}/mcp`), {
        requestInit: {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        },
      }),
    );
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name);
    expect(names).toContain('list_diagrams');
    // Writing was taken away on the consent page.
    expect(names).not.toContain('create_diagram');
    await client.close();

    // The app is listed in settings, and can be disconnected there.
    await page.goto('/settings/apps');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Connected apps' }),
    ).toBeVisible();
    await expect(page.getByText('Test Assistant')).toBeVisible();
    await page
      .getByRole('button', { name: 'Disconnect Test Assistant' })
      .click();
    const confirm = page.getByRole('alertdialog', {
      name: 'Disconnect “Test Assistant”?',
    });
    await confirm.getByRole('button', { name: 'Disconnect' }).click();
    await expect(page.getByText('No apps connected.')).toBeVisible();

    const refused = await request.post('/mcp', {
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
        Accept: 'application/json, text/event-stream',
      },
      data: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    });
    expect(refused.status()).toBe(401);
  });

  test('the person cancels; the app hears “access denied”', async ({
    page,
    request,
  }) => {
    const clientId = await registerApp(request, 'Unwanted App');
    await page.goto(authorizeUrl(clientId));
    await expect(
      page.getByRole('heading', { name: 'Connect Unwanted App to Freagram?' }),
    ).toBeVisible();

    const back = await answerFrom(page, () =>
      page.getByRole('button', { name: 'Cancel' }).click(),
    );
    expect(back.searchParams.get('error')).toBe('access_denied');
    expect(back.searchParams.get('state')).toBe('e2e-state');
    expect(back.searchParams.get('iss')).toBe(APP_URL);
    expect(back.searchParams.get('code')).toBeNull();
  });

  test('a request from an unknown app is not sent anywhere', async ({
    page,
  }) => {
    await page.goto(authorizeUrl('fgc_nobody-registered-this'));
    await expect(
      page.getByRole('heading', { name: 'This request cannot be used' }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Freagram does not know this app' }),
    ).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/oauth/authorize');
  });
});
