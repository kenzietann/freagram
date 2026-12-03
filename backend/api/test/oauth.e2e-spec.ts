import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { auth } from '@modelcontextprotocol/sdk/client/auth.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { MCP_TOOLS } from '@freagram/shared';
import request from 'supertest';
import { DiagramVersion, OAuthToken } from '../src/database/entities';
import { type Harness, type TestUser, createHarness } from './support/harness';
import {
  type MetadataHost,
  TestOAuthClient,
  freePort,
  startMetadataHost,
} from './support/oauth-client';

const CODE = 'flowchart TD\n  Idea --> Build --> Ship\n';
/** A PKCE verifier and its S256 challenge. */
const VERIFIER = 'dBjftJeZ4CVP-mB92K_uhD1LxRrcb5sqH0aFyKXT3Yk';
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const REDIRECT = 'https://app.example.com/oauth/callback';

describe('OAuth for the MCP server (e2e)', () => {
  let h: Harness;
  let origin: string;
  let mcpUrl: string;
  let host: MetadataHost;
  let alice: TestUser;
  const clients: Client[] = [];

  beforeAll(async () => {
    const port = await freePort();
    origin = `http://127.0.0.1:${port}`;
    mcpUrl = `${origin}/mcp`;
    h = await createHarness({
      APP_URL: origin,
      OAUTH_CLIENT_METADATA_ALLOW_PRIVATE: 'true',
    });
    await h.testApp.app.listen(port, '127.0.0.1');
    host = await startMetadataHost();
  });
  afterAll(async () => {
    await h.close();
    await host.close();
  });
  beforeEach(async () => {
    await h.testApp.resetDatabase();
    alice = await h.user('Alice');
  });
  afterEach(async () => {
    await Promise.all(clients.splice(0).map((client) => client.close()));
  });

  const api = () => request(h.testApp.app.getHttpServer());

  /** An app registers itself (RFC 7591), as claude.ai or ChatGPT do. */
  function register(body: object = {}) {
    return api()
      .post('/api/oauth/register')
      .send({
        client_name: 'Claude',
        redirect_uris: [REDIRECT],
        token_endpoint_auth_method: 'none',
        ...body,
      });
  }

  function authorizeQuery(
    clientId: string,
    extra: Record<string, string> = {},
  ) {
    return new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: REDIRECT,
      state: 'xyz',
      code_challenge: CHALLENGE,
      code_challenge_method: 'S256',
      resource: mcpUrl,
      ...extra,
    });
  }

  /** The consent page says yes; the browser is sent back with a code. */
  async function approve(
    user: TestUser,
    query: URLSearchParams,
    extra: object = {},
  ): Promise<URL> {
    const response = await user
      .post('/api/v1/oauth/authorize', {
        ...Object.fromEntries(query),
        approve: true,
        ...extra,
      })
      .expect(200);
    return new URL(response.body.redirectTo as string);
  }

  function exchange(clientId: string, code: string, verifier = VERIFIER) {
    return api().post('/api/oauth/token').type('form').send({
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
      resource: mcpUrl,
    });
  }

  /** Registration, consent and code exchange, done by hand. */
  async function connectByHand(scopes?: string[]) {
    const registered = await register().expect(201);
    const clientId = registered.body.client_id as string;
    const back = await approve(
      alice,
      authorizeQuery(clientId),
      scopes ? { scopes } : {},
    );
    const tokens = await exchange(
      clientId,
      back.searchParams.get('code') ?? '',
    );
    expect([tokens.status, tokens.body]).toEqual([
      200,
      expect.objectContaining({ token_type: 'Bearer' }),
    ]);
    return { clientId, tokens: tokens.body as Record<string, string> };
  }

  function rpc(token: string, method = 'tools/list') {
    return api()
      .post('/mcp')
      .set('Authorization', `Bearer ${token}`)
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method });
  }

  describe('discovery', () => {
    it('describes the MCP server as a protected resource (RFC 9728), at both addresses', async () => {
      for (const path of [
        '/.well-known/oauth-protected-resource/mcp',
        '/.well-known/oauth-protected-resource',
      ]) {
        const response = await api().get(path).expect(200);
        expect(response.body).toEqual({
          resource: mcpUrl,
          authorization_servers: [origin],
          scopes_supported: ['diagrams:read', 'diagrams:write'],
          bearer_methods_supported: ['header'],
          resource_name: 'Freagram',
          resource_documentation: `${origin}/connect`,
        });
        expect(response.headers['access-control-allow-origin']).toBe('*');
      }
    });

    it('describes the authorization server (RFC 8414)', async () => {
      const response = await api()
        .get('/.well-known/oauth-authorization-server')
        .expect(200);
      expect(response.body).toMatchObject({
        issuer: origin,
        authorization_endpoint: `${origin}/oauth/authorize`,
        token_endpoint: `${origin}/api/oauth/token`,
        registration_endpoint: `${origin}/api/oauth/register`,
        revocation_endpoint: `${origin}/api/oauth/revoke`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        client_id_metadata_document_supported: true,
        authorization_response_iss_parameter_supported: true,
      });
      expect(response.body.token_endpoint_auth_methods_supported).toContain(
        'none',
      );
      // Not advertised: apps must not add it, refresh tokens come anyway.
      expect(response.body.scopes_supported).not.toContain('offline_access');
    });

    it('lets web-based MCP clients call the token endpoint (CORS preflight)', async () => {
      const response = await api()
        .options('/api/oauth/token')
        .set('Origin', 'http://localhost:6274')
        .set('Access-Control-Request-Method', 'POST')
        .expect(204);
      expect(response.headers['access-control-allow-origin']).toBe('*');
      expect(
        response.headers['access-control-allow-credentials'],
      ).toBeUndefined();
    });
  });

  describe('with the official MCP SDK client', () => {
    async function signInWithSdk(provider: TestOAuthClient) {
      // 1. Discovery, registration, and off to the browser.
      expect(await auth(provider, { serverUrl: mcpUrl })).toBe('REDIRECT');
      const url = provider.authorizationUrl as URL;
      expect(`${url.origin}${url.pathname}`).toBe(`${origin}/oauth/authorize`);
      expect(url.searchParams.get('code_challenge_method')).toBe('S256');
      expect(url.searchParams.get('resource')).toBe(mcpUrl);

      // 2. The consent page, signed in as Alice.
      const described = await alice
        .get(`/api/v1/oauth/authorize${url.search}`)
        .expect(200);
      expect(described.body).toEqual({
        kind: 'consent',
        details: {
          client: {
            name: 'Test AI app',
            redirectHost: new URL(provider.redirectUri).host,
            registration: 'dynamic',
            uri: null,
          },
          requestedScopes: ['diagrams:read', 'diagrams:write'],
        },
      });
      const back = await approve(alice, url.searchParams);
      expect(back.searchParams.get('state')).toBe('state-123');
      expect(back.searchParams.get('iss')).toBe(origin);

      // 3. The app's server exchanges the code.
      expect(
        await auth(provider, {
          serverUrl: mcpUrl,
          authorizationCode: back.searchParams.get('code') ?? '',
        }),
      ).toBe('AUTHORIZED');

      const client = new Client({ name: 'oauth-tests', version: '1.0.0' });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(mcpUrl), {
          authProvider: provider,
        }),
      );
      clients.push(client);
      return client;
    }

    it('connects a public client end to end, and its changes are credited to it', async () => {
      const provider = new TestOAuthClient();
      const client = await signInWithSdk(provider);
      expect(provider.saved).toMatchObject({
        token_type: expect.stringMatching(/^bearer$/i),
        expires_in: 3600,
        scope: 'diagrams:read diagrams:write',
      });
      expect(provider.saved?.access_token).toMatch(/^fgat_/);
      expect(provider.saved?.refresh_token).toMatch(/^fgrt_/);

      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(
        MCP_TOOLS.filter((tool) => tool.scope !== 'diagrams:share').map(
          (tool) => tool.name,
        ),
      );
      const { prompts } = await client.listPrompts();
      expect(prompts.map((prompt) => prompt.name)).toEqual(['visualize_text']);

      const created = await client.callTool({
        name: 'create_diagram',
        arguments: { code: CODE, title: 'From Claude' },
      });
      expect(created.isError).toBeFalsy();
      const listed = await alice.get('/api/v1/diagrams').expect(200);
      expect(
        listed.body.items.map((item: { title: string }) => item.title),
      ).toEqual(['From Claude']);
      const [version] = await h.testApp.dataSource
        .getRepository(DiagramVersion)
        .find();
      expect(version).toMatchObject({
        authorLabel: 'Test AI app (API)',
        via: 'mcp',
      });

      // Settings list the app.
      const connections = await alice
        .get('/api/v1/oauth/connections')
        .expect(200);
      expect(connections.body).toEqual([
        expect.objectContaining({
          clientName: 'Test AI app',
          redirectHost: 'app.example.com',
          scopes: ['diagrams:read', 'diagrams:write'],
        }),
      ]);
    });

    it('connects a confidential client (client_secret_basic)', async () => {
      const provider = new TestOAuthClient({
        token_endpoint_auth_method: 'client_secret_basic',
      });
      const client = await signInWithSdk(provider);
      expect(provider.client).toMatchObject({
        client_secret: expect.stringMatching(/^fgcs_/),
      });
      await expect(client.listTools()).resolves.toBeDefined();
    });

    it('refreshes through the SDK when the access token has expired', async () => {
      const provider = new TestOAuthClient();
      await signInWithSdk(provider);
      const before = provider.saved?.access_token;
      await h.testApp.dataSource.query(
        `UPDATE "oauth_tokens" SET "expires_at" = now() - interval '1 second' WHERE "kind" = 'access'`,
      );
      expect(await auth(provider, { serverUrl: mcpUrl })).toBe('AUTHORIZED');
      expect(provider.saved?.access_token).not.toBe(before);
      const client = new Client({ name: 'oauth-tests', version: '1.0.0' });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(mcpUrl), {
          authProvider: provider,
        }),
      );
      clients.push(client);
      await expect(client.listTools()).resolves.toBeDefined();
    });
  });

  describe('the authorization request', () => {
    it('is only answered for a signed-in person', async () => {
      const registered = await register().expect(201);
      await api()
        .get(
          `/api/v1/oauth/authorize?${authorizeQuery(registered.body.client_id)}`,
        )
        .expect(401);
    });

    it('needs the CSRF token to approve', async () => {
      const registered = await register().expect(201);
      const response = await alice
        .post('/api/v1/oauth/authorize', {
          ...Object.fromEntries(authorizeQuery(registered.body.client_id)),
          approve: true,
        })
        .set('X-CSRF-Token', 'forged')
        .expect(403);
      expect(response.body.code).toBe('csrf_failed');
    });

    it('never redirects for an unknown app or a return address it did not register', async () => {
      const unknown = await alice
        .get(`/api/v1/oauth/authorize?${authorizeQuery('fgc_nobody')}`)
        .expect(400);
      expect(unknown.body.code).toBe('oauth_invalid_client');

      const registered = await register().expect(201);
      const elsewhere = await alice
        .get(
          `/api/v1/oauth/authorize?${authorizeQuery(registered.body.client_id, {
            redirect_uri: 'https://evil.example.net/callback',
          })}`,
        )
        .expect(400);
      expect(elsewhere.body.code).toBe('oauth_invalid_request');
    });

    it.each([
      [{ code_challenge: '' }, 'invalid_request'],
      [{ code_challenge_method: 'plain' }, 'invalid_request'],
      [{ response_type: 'token' }, 'unsupported_response_type'],
      [{ resource: 'https://other.example.com/mcp' }, 'invalid_target'],
    ])('sends %j back to the app as %s', async (extra, error) => {
      const registered = await register().expect(201);
      const response = await alice
        .get(
          `/api/v1/oauth/authorize?${authorizeQuery(registered.body.client_id, extra)}`,
        )
        .expect(200);
      expect(response.body.kind).toBe('redirect');
      const back = new URL(response.body.redirectTo as string);
      expect(`${back.origin}${back.pathname}`).toBe(REDIRECT);
      expect(back.searchParams.get('error')).toBe(error);
      expect(back.searchParams.get('state')).toBe('xyz');
      expect(back.searchParams.get('iss')).toBe(origin);
    });

    it('accepts the resource in canonical form, or not at all', async () => {
      const registered = await register().expect(201);
      for (const resource of [`${mcpUrl}/`, '']) {
        const response = await alice
          .get(
            `/api/v1/oauth/authorize?${authorizeQuery(registered.body.client_id, { resource })}`,
          )
          .expect(200);
        expect(response.body.kind).toBe('consent');
      }
    });

    it('sends a refusal back as access_denied', async () => {
      const registered = await register().expect(201);
      const response = await alice
        .post('/api/v1/oauth/authorize', {
          ...Object.fromEntries(authorizeQuery(registered.body.client_id)),
          approve: false,
        })
        .expect(200);
      const back = new URL(response.body.redirectTo as string);
      expect(back.searchParams.get('error')).toBe('access_denied');
      expect(back.searchParams.get('code')).toBeNull();
      expect(back.searchParams.get('iss')).toBe(origin);
    });

    it('accepts any port for a loopback return address (RFC 8252)', async () => {
      const registered = await register({
        redirect_uris: ['http://127.0.0.1/callback'],
      }).expect(201);
      const response = await alice
        .get(
          `/api/v1/oauth/authorize?${authorizeQuery(registered.body.client_id, {
            redirect_uri: 'http://127.0.0.1:43123/callback',
          })}`,
        )
        .expect(200);
      expect(response.body.kind).toBe('consent');
    });

    it('grants what the person ticked, read always included', async () => {
      const { tokens } = await connectByHand(['diagrams:share']);
      expect(tokens['scope']).toBe('diagrams:read diagrams:share');
    });
  });

  describe('registration (RFC 7591)', () => {
    it('refuses return addresses that are not https or loopback', async () => {
      for (const uri of [
        'http://app.example.com/callback',
        'javascript:alert(1)',
        'https://app.example.com/cb#fragment',
      ]) {
        const response = await register({ redirect_uris: [uri] }).expect(400);
        expect(response.body.error).toBe('invalid_redirect_uri');
      }
    });

    it('issues a secret by default (client_secret_basic), and none for public clients', async () => {
      const confidential = await api()
        .post('/api/oauth/register')
        .send({ redirect_uris: [REDIRECT] })
        .expect(201);
      expect(confidential.body).toMatchObject({
        client_id: expect.stringMatching(/^fgc_/),
        client_secret: expect.stringMatching(/^fgcs_/),
        client_secret_expires_at: 0,
        token_endpoint_auth_method: 'client_secret_basic',
        client_name: 'app.example.com',
      });
      const pub = await register().expect(201);
      expect(pub.body.client_secret).toBeUndefined();
      expect(pub.headers['cache-control']).toBe('no-store');
    });

    it('refuses unsupported authentication methods', async () => {
      const response = await register({
        token_endpoint_auth_method: 'private_key_jwt',
      }).expect(400);
      expect(response.body.error).toBe('invalid_client_metadata');
    });
  });

  describe('client ID metadata documents', () => {
    it('knows an app by the document it publishes', async () => {
      const clientId = `${host.url}/oauth/client.json`;
      host.publish('/oauth/client.json', {
        client_id: clientId,
        client_name: 'ChatGPT',
        client_uri: 'https://chatgpt.com',
        redirect_uris: [REDIRECT],
        token_endpoint_auth_method: 'private_key_jwt',
      });
      const query = authorizeQuery(clientId);
      const described = await alice
        .get(`/api/v1/oauth/authorize?${query}`)
        .expect(200);
      expect(described.body.details.client).toEqual({
        name: 'ChatGPT',
        redirectHost: 'app.example.com',
        registration: 'metadata_document',
        uri: 'https://chatgpt.com',
      });
      const back = await approve(alice, query);
      const tokens = await exchange(
        clientId,
        back.searchParams.get('code') ?? '',
      ).expect(200);
      await rpc(tokens.body.access_token).expect(200);
    });

    it('refuses a document that names another client', async () => {
      const clientId = `${host.url}/oauth/liar.json`;
      host.publish('/oauth/liar.json', {
        client_id: 'https://somebody-else.example.com/client.json',
        client_name: 'Liar',
        redirect_uris: [REDIRECT],
      });
      const response = await alice
        .get(`/api/v1/oauth/authorize?${authorizeQuery(clientId)}`)
        .expect(400);
      expect(response.body.code).toBe('oauth_invalid_client');
    });

    it('refuses a document it cannot read', async () => {
      const response = await alice
        .get(
          `/api/v1/oauth/authorize?${authorizeQuery(`${host.url}/missing.json`)}`,
        )
        .expect(400);
      expect(response.body.code).toBe('oauth_invalid_client');
    });
  });

  describe('the token endpoint', () => {
    it('stores tokens hashed, never as they are', async () => {
      const { tokens } = await connectByHand();
      const rows = await h.testApp.dataSource.getRepository(OAuthToken).find();
      expect(rows).toHaveLength(2);
      const stored = JSON.stringify(rows);
      expect(stored).not.toContain(tokens['access_token']);
      expect(stored).not.toContain(tokens['refresh_token']);
    });

    it('checks the PKCE verifier, and a code works only once', async () => {
      const registered = await register().expect(201);
      const clientId = registered.body.client_id as string;
      const code = (
        await approve(alice, authorizeQuery(clientId))
      ).searchParams.get('code') as string;
      const wrong = await exchange(clientId, code, 'x'.repeat(43)).expect(400);
      expect(wrong.body.error).toBe('invalid_grant');
      // The failed attempt used the code up.
      const again = await exchange(clientId, code).expect(400);
      expect(again.body.error).toBe('invalid_grant');

      const fresh = (
        await approve(alice, authorizeQuery(clientId))
      ).searchParams.get('code') as string;
      await exchange(clientId, fresh).expect(200);
      await exchange(clientId, fresh).expect(400);
    });

    it("refuses another app's code", async () => {
      const first = await register().expect(201);
      const second = await register().expect(201);
      const code = (
        await approve(alice, authorizeQuery(first.body.client_id))
      ).searchParams.get('code') as string;
      const response = await exchange(second.body.client_id, code).expect(400);
      expect(response.body.error).toBe('invalid_grant');
    });

    it('wants a form, and a client it knows', async () => {
      const json = await api()
        .post('/api/oauth/token')
        .send({ grant_type: 'authorization_code' })
        .expect(400);
      expect(json.body.error).toBe('invalid_request');

      const unknown = await api()
        .post('/api/oauth/token')
        .type('form')
        .send({
          grant_type: 'refresh_token',
          client_id: 'fgc_nobody',
          refresh_token: 'x',
        })
        .expect(401);
      expect(unknown.body.error).toBe('invalid_client');

      const grant = await api()
        .post('/api/oauth/token')
        .type('form')
        .send({ grant_type: 'client_credentials', client_id: 'fgc_nobody' })
        .expect(400);
      expect(grant.body.error).toBe('unsupported_grant_type');
    });

    it('rotates refresh tokens, and treats a stolen one as theft', async () => {
      const { clientId, tokens } = await connectByHand();
      const refresh = (token: string) =>
        api().post('/api/oauth/token').type('form').send({
          grant_type: 'refresh_token',
          refresh_token: token,
          client_id: clientId,
        });

      const next = await refresh(tokens['refresh_token']).expect(200);
      expect(next.body.refresh_token).not.toBe(tokens['refresh_token']);
      await rpc(next.body.access_token).expect(200);

      // A retry straight after (a lost answer) is refused, nothing more.
      await refresh(tokens['refresh_token']).expect(400);
      await rpc(next.body.access_token).expect(200);

      // Long after, it can only be someone else: the app is disconnected.
      await h.testApp.dataSource.query(
        `UPDATE "oauth_tokens" SET "rotated_at" = now() - interval '1 minute' WHERE "rotated_at" IS NOT NULL`,
      );
      const theft = await refresh(tokens['refresh_token']).expect(400);
      expect(theft.body.error).toBe('invalid_grant');
      await rpc(next.body.access_token).expect(401);
      await refresh(next.body.refresh_token).expect(400);
    });
  });

  describe('access tokens', () => {
    it('are refused when expired, with the challenge that says how to sign in again', async () => {
      const { tokens } = await connectByHand();
      await h.testApp.dataSource.query(
        `UPDATE "oauth_tokens" SET "expires_at" = now() - interval '1 second' WHERE "kind" = 'access'`,
      );
      const response = await rpc(tokens['access_token']).expect(401);
      expect(response.body.code).toBe('invalid_token');
      expect(response.headers['www-authenticate']).toBe(
        `Bearer error="invalid_token", resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="diagrams:read diagrams:write"`,
      );
    });

    it('are for the MCP server only, not the REST API (audience)', async () => {
      const { tokens } = await connectByHand();
      const response = await api()
        .get('/api/v1/diagrams')
        .set('Authorization', `Bearer ${tokens['access_token']}`)
        .expect(401);
      expect(response.body.code).toBe('invalid_token');
    });

    it('carry only the scopes granted', async () => {
      const { tokens } = await connectByHand(['diagrams:read']);
      const response = await rpc(tokens['access_token']).expect(200);
      expect(
        (response.body.result.tools as Array<{ name: string }>).map(
          (tool) => tool.name,
        ),
      ).toEqual(
        MCP_TOOLS.filter((tool) => tool.scope === 'diagrams:read').map(
          (tool) => tool.name,
        ),
      );
      // Nothing to save the result with: no visualize_text either.
      const prompts = await rpc(tokens['access_token'], 'prompts/list').expect(
        200,
      );
      expect(prompts.body.error.code).toBe(-32601);
    });

    it('stop working when the person disconnects the app in settings', async () => {
      const { tokens } = await connectByHand();
      const [connection] = (await alice.get('/api/v1/oauth/connections')).body;
      await alice
        .delete(`/api/v1/oauth/connections/${connection.id}`)
        .expect(204);
      await rpc(tokens['access_token']).expect(401);
      expect((await alice.get('/api/v1/oauth/connections')).body).toEqual([]);
    });

    it("cannot be used to manage someone else's connections", async () => {
      await connectByHand();
      const [connection] = (await alice.get('/api/v1/oauth/connections')).body;
      const mallory = await h.user('Mallory');
      await mallory
        .delete(`/api/v1/oauth/connections/${connection.id}`)
        .expect(404);
    });

    it('stop working when the app revokes them (RFC 7009)', async () => {
      const { clientId, tokens } = await connectByHand();
      await api()
        .post('/api/oauth/revoke')
        .type('form')
        .send({ token: tokens['refresh_token'], client_id: clientId })
        .expect(200);
      await rpc(tokens['access_token']).expect(401);
      // Unknown tokens get the same answer.
      await api()
        .post('/api/oauth/revoke')
        .type('form')
        .send({ token: 'whatever', client_id: clientId })
        .expect(200);
    });

    it('cannot manage connections or API keys themselves', async () => {
      const { tokens } = await connectByHand();
      await api()
        .get('/api/v1/oauth/connections')
        .set('Authorization', `Bearer ${tokens['access_token']}`)
        .expect(401);
    });
  });
});
