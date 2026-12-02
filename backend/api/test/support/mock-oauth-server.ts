import {
  type IncomingMessage,
  type Server,
  type ServerResponse,
  createServer,
} from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * A stand-in for Google and GitHub, used by the API e2e suite and by the
 * Playwright tests. It speaks just enough OAuth 2.0 for the real Passport
 * strategies to complete a sign-in against it:
 *
 *   GET  /<provider>/authorize   consent screen (or instant redirect)
 *   POST /<provider>/token       code -> access token
 *   GET  /google/userinfo        OpenID Connect userinfo
 *   GET  /github/user            GitHub user
 *   GET  /github/user/emails     GitHub emails
 *   POST /resend/emails          Resend's "send an email" (kept, not sent)
 *   GET  /resend/emails?to=…     what was "sent" to an address, newest last
 *
 * It is stateless: the authorization code and the access token are simply
 * the chosen identity, base64url-encoded. NEVER deploy this anywhere.
 */
export interface MockIdentity {
  /** Stable account id at the provider. */
  sub: string;
  email: string;
  emailVerified?: boolean;
  name?: string;
  picture?: string;
}

export interface MockOAuthServer {
  url: string;
  port: number;
  /** Environment variables that point the API at this mock. */
  env: Record<string, string>;
  close(): Promise<void>;
}

export function encodeIdentity(identity: MockIdentity): string {
  return Buffer.from(JSON.stringify(identity)).toString('base64url');
}

function decodeIdentity(value: string | null | undefined): MockIdentity | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    ) as MockIdentity;
    return typeof parsed.sub === 'string' && typeof parsed.email === 'string'
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function send(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): void {
  const isString = typeof body === 'string';
  response.writeHead(status, {
    'content-type': isString ? 'text/html; charset=utf-8' : 'application/json',
    'cache-control': 'no-store',
    ...headers,
  });
  response.end(isString ? body : JSON.stringify(body));
}

function redirect(response: ServerResponse, location: string): void {
  response.writeHead(302, { location, 'cache-control': 'no-store' });
  response.end();
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

function bearerToken(request: IncomingMessage, url: URL): string | null {
  const header = request.headers.authorization;
  if (header?.toLowerCase().startsWith('bearer ')) return header.slice(7);
  return url.searchParams.get('access_token');
}

function consentPage(provider: string, url: URL): string {
  const hidden = [
    'client_id',
    'redirect_uri',
    'state',
    'scope',
    'response_type',
  ]
    .map((name) => {
      const value = url.searchParams.get(name);
      return value === null
        ? ''
        : `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Mock ${escapeHtml(provider)} sign-in</title></head>
<body>
  <h1>Mock ${escapeHtml(provider)} sign-in</h1>
  <p>Test double for the real provider. Choose who to sign in as.</p>
  <form method="get" action="${escapeHtml(url.pathname)}">
    ${hidden}
    <label>Account id <input name="mock_sub" value="mock-user-1" required></label><br>
    <label>Email <input name="mock_email" type="email" value="mock.user@example.com" required></label><br>
    <label>Name <input name="mock_name" value="Mock User"></label><br>
    <label><input name="mock_verified" type="checkbox" value="1" checked> Email verified</label><br>
    <button type="submit" name="mock_action" value="approve">Approve</button>
    <button type="submit" name="mock_action" value="deny">Deny</button>
  </form>
</body>
</html>`;
}

function handleAuthorize(
  provider: string,
  url: URL,
  response: ServerResponse,
): void {
  const redirectUri = url.searchParams.get('redirect_uri');
  const state = url.searchParams.get('state') ?? '';
  if (!redirectUri) {
    send(response, 400, { error: 'missing redirect_uri' });
    return;
  }
  const target = new URL(redirectUri);
  if (state) target.searchParams.set('state', state);

  const denied =
    url.searchParams.get('mock_error') === 'access_denied' ||
    url.searchParams.get('mock_action') === 'deny';
  if (denied) {
    target.searchParams.set('error', 'access_denied');
    redirect(response, target.toString());
    return;
  }

  let identity = decodeIdentity(url.searchParams.get('mock_identity'));
  if (!identity && url.searchParams.get('mock_action') === 'approve') {
    identity = {
      sub: url.searchParams.get('mock_sub') ?? '',
      email: url.searchParams.get('mock_email') ?? '',
      name: url.searchParams.get('mock_name') ?? undefined,
      emailVerified: url.searchParams.get('mock_verified') === '1',
    };
  }
  if (!identity) {
    send(response, 200, consentPage(provider, url));
    return;
  }

  target.searchParams.set('code', encodeIdentity(identity));
  redirect(response, target.toString());
}

async function handleToken(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const form = new URLSearchParams(await readBody(request));
  const identity = decodeIdentity(form.get('code'));
  if (!identity) {
    send(response, 400, { error: 'invalid_grant' });
    return;
  }
  send(response, 200, {
    access_token: encodeIdentity(identity),
    token_type: 'bearer',
    scope: 'mock',
  });
}

function handleResource(
  path: string,
  identity: MockIdentity,
  response: ServerResponse,
): void {
  const verified = identity.emailVerified !== false;
  switch (path) {
    case '/google/userinfo':
      send(response, 200, {
        sub: identity.sub,
        name: identity.name,
        email: identity.email,
        email_verified: verified,
        picture: identity.picture,
      });
      return;
    case '/github/user':
      send(response, 200, {
        id: identity.sub,
        login: identity.email.split('@')[0],
        name: identity.name ?? null,
        avatar_url: identity.picture,
      });
      return;
    case '/github/user/emails':
      send(response, 200, [
        { email: identity.email, primary: true, verified, visibility: null },
      ]);
      return;
    default:
      send(response, 404, { error: 'not_found' });
  }
}

export function mockOAuthEnv(baseUrl: string): Record<string, string> {
  return {
    GOOGLE_CLIENT_ID: 'mock-google-client',
    GOOGLE_CLIENT_SECRET: 'mock-google-secret',
    GOOGLE_AUTHORIZATION_URL: `${baseUrl}/google/authorize`,
    GOOGLE_TOKEN_URL: `${baseUrl}/google/token`,
    GOOGLE_USERINFO_URL: `${baseUrl}/google/userinfo`,
    GITHUB_CLIENT_ID: 'mock-github-client',
    GITHUB_CLIENT_SECRET: 'mock-github-secret',
    GITHUB_AUTHORIZATION_URL: `${baseUrl}/github/authorize`,
    GITHUB_TOKEN_URL: `${baseUrl}/github/token`,
    GITHUB_USER_URL: `${baseUrl}/github/user`,
    GITHUB_EMAILS_URL: `${baseUrl}/github/user/emails`,
    RESEND_API_KEY: 're_mock_key',
    RESEND_API_URL: `${baseUrl}/resend`,
    EMAIL_FROM: 'Freagram <noreply@freagram.test>',
  };
}

/** An email the API asked Resend to send. */
export interface MockEmail {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}

export async function startMockOAuthServer(port = 0): Promise<MockOAuthServer> {
  const emails: MockEmail[] = [];
  const server: Server = createServer((request, response) => {
    void (async () => {
      const url = new URL(request.url ?? '/', 'http://mock.invalid');
      if (url.pathname === '/resend/emails' && request.method === 'POST') {
        if (request.headers.authorization !== 'Bearer re_mock_key') {
          send(response, 401, {
            name: 'validation_error',
            message: 'API key is invalid',
          });
          return;
        }
        const email = JSON.parse(await readBody(request)) as MockEmail;
        emails.push({ ...email, to: [email.to].flat() });
        send(response, 200, { id: `mock-${emails.length}` });
        return;
      }
      if (url.pathname === '/resend/emails' && request.method === 'GET') {
        const to = url.searchParams.get('to');
        send(
          response,
          200,
          emails.filter((email) => !to || email.to.includes(to)),
        );
        return;
      }
      const match = /^\/(google|github)\/(authorize|token)$/.exec(url.pathname);
      if (match && match[2] === 'authorize' && request.method === 'GET') {
        handleAuthorize(match[1], url, response);
        return;
      }
      if (match && match[2] === 'token' && request.method === 'POST') {
        await handleToken(request, response);
        return;
      }
      if (url.pathname === '/health') {
        send(response, 200, { status: 'ok' });
        return;
      }
      const identity = decodeIdentity(bearerToken(request, url));
      if (!identity) {
        send(response, 401, { error: 'invalid_token' });
        return;
      }
      handleResource(url.pathname, identity, response);
    })().catch(() => {
      if (!response.headersSent) send(response, 500, { error: 'mock_failed' });
    });
  });

  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  );
  const actualPort = (server.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${actualPort}`;

  return {
    url,
    port: actualPort,
    env: mockOAuthEnv(url),
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
