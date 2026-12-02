// Checks a running Freagram deployment from the outside: that the pieces are
// wired together (web, API, database, live collaboration, the agent API) and
// that the protections a browser relies on are in place.
//
//   node scripts/check-deployment.mjs https://freagram.example.com
//
// It signs in nowhere and changes nothing. `--insecure` accepts a certificate
// no authority has signed (a local trial run with Caddy's own).
import { existsSync, readFileSync } from 'node:fs';
import { WebSocket } from 'ws';

const args = process.argv.slice(2);
const insecure = args.includes('--insecure');
const address = args.find((arg) => !arg.startsWith('--'));
if (!address) {
  console.error(
    'Usage: node scripts/check-deployment.mjs <https://your.host> [--insecure]',
  );
  process.exit(2);
}
let base;
try {
  base = new URL(address);
} catch {
  console.error(`Not a URL: ${address}`);
  process.exit(2);
}
if (insecure) {
  // Only for this run of this script: nothing here carries a secret.
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  process.removeAllListeners('warning');
}

const origin = base.origin;
const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
let failed = 0;
let warned = 0;
const ok = (what, detail = '') =>
  console.log(`  ok    ${what}${detail ? ` — ${detail}` : ''}`);
const fail = (what, detail) => {
  failed++;
  console.log(`  FAIL  ${what} — ${detail}`);
};
const warn = (what, detail) => {
  warned++;
  console.log(`  warn  ${what} — ${detail}`);
};
const check = (what, passed, detail) =>
  passed ? ok(what) : fail(what, detail);

/** A request that never follows a redirect and never hangs. */
async function get(path, init = {}) {
  const response = await fetch(new URL(path, origin), {
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
    ...init,
  });
  return {
    status: response.status,
    headers: response.headers,
    text: await response.text(),
  };
}
const json = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
const squeeze = (text) => text.replace(/\s+/g, ' ').trim();

async function section(title, run) {
  console.log(`\n${title}`);
  try {
    await run();
  } catch (error) {
    fail(title, error instanceof Error ? error.message : String(error));
  }
}

console.log(`Checking ${origin}`);

await section('The address', async () => {
  if (base.protocol === 'https:') {
    ok('served over HTTPS');
  } else if (local) {
    warn(
      'served over plain http',
      'fine on this machine; a deployment needs HTTPS',
    );
  } else {
    fail(
      'served over plain http',
      'session cookies are marked Secure: nobody can stay signed in',
    );
  }
});

await section('API and database', async () => {
  const health = await get('/api/health');
  check(
    'GET /api/health answers 200',
    health.status === 200,
    `status ${health.status}: the API is down or cannot reach PostgreSQL`,
  );
  const anonymous = await get('/api/v1/diagrams');
  check(
    '/api/ reaches the API, which asks who is calling',
    anonymous.status === 401 && json(anonymous.text) !== null,
    `expected a JSON 401, got ${anonymous.status}`,
  );
});

await section('Sign-in', async () => {
  const response = await get('/api/auth/providers');
  const providers = json(response.text)?.providers;
  if (!Array.isArray(providers)) {
    fail('sign-in providers', `unexpected answer (status ${response.status})`);
  } else if (providers.length === 0) {
    fail(
      'sign-in providers',
      'none is configured: set GOOGLE_* and/or GITHUB_* (nobody can sign in)',
    );
  } else {
    ok('sign-in providers', providers.join(', '));
    for (const provider of providers) {
      console.log(
        `        callback to register: ${origin}/api/auth/${provider}/callback`,
      );
    }
  }
});

await section('The page and its protections', async () => {
  const page = await get('/');
  check('GET / answers 200', page.status === 200, `status ${page.status}`);
  const header = (name) => page.headers.get(name) ?? '';

  const csp = header('content-security-policy');
  if (!csp) {
    fail('Content-Security-Policy', 'the header is missing');
  } else if (existsSync('frontend/web/csp.txt')) {
    const expected = squeeze(readFileSync('frontend/web/csp.txt', 'utf8'));
    check(
      'Content-Security-Policy is the one in frontend/web/csp.txt',
      squeeze(csp) === expected,
      'it differs: a proxy in front may be replacing it',
    );
  } else {
    check(
      "Content-Security-Policy allows scripts from 'self' (and Cloudflare Web Analytics) only",
      /script-src 'self'( https:\/\/static\.cloudflareinsights\.com)?(;|$)/.test(
        csp,
      ),
      csp,
    );
  }
  check(
    'X-Content-Type-Options: nosniff',
    header('x-content-type-options') === 'nosniff',
    `"${header('x-content-type-options')}"`,
  );
  check(
    'the page cannot be framed',
    header('x-frame-options') === 'DENY' && /frame-ancestors 'none'/.test(csp),
    `X-Frame-Options "${header('x-frame-options')}"`,
  );
  check(
    'Referrer-Policy',
    header('referrer-policy') !== '',
    'the header is missing',
  );
  check(
    'Permissions-Policy',
    header('permissions-policy') !== '',
    'the header is missing',
  );
  check(
    'Cross-Origin-Opener-Policy: same-origin',
    header('cross-origin-opener-policy') === 'same-origin',
    `"${header('cross-origin-opener-policy')}"`,
  );
  check(
    'the page itself is never cached',
    /no-store/.test(header('cache-control')),
    `Cache-Control "${header('cache-control')}"`,
  );
  if (base.protocol === 'https:') {
    check(
      'Strict-Transport-Security',
      /max-age=\d+/.test(header('strict-transport-security')),
      'the header is missing: set it where TLS ends',
    );
  }

  const inline = [
    ...page.text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi),
  ].filter(
    ([, attributes, body]) => !/\bsrc\s*=/.test(attributes) && body.trim(),
  ).length;
  check(
    'the page needs no inline script',
    inline === 0,
    `${inline} inline script(s): the policy above will not run them`,
  );

  const script = /<script\b[^>]*\bsrc="([^"]+\.js)"/i.exec(page.text)?.[1];
  if (script) {
    const asset = await get(script.startsWith('/') ? script : `/${script}`);
    check(
      'scripts are served, and cached for good',
      asset.status === 200 &&
        /immutable/.test(asset.headers.get('cache-control') ?? ''),
      `status ${asset.status}, Cache-Control "${asset.headers.get('cache-control')}"`,
    );
  } else {
    fail('the page loads the app', 'no script found in it');
  }

  const deep = await get('/d/00000000-0000-4000-8000-000000000000');
  check(
    'a link into the app opens the app',
    deep.status === 200 && /<fg-root|<app-root|<script/i.test(deep.text),
    `status ${deep.status}`,
  );
});

if (base.protocol === 'https:' && !base.port) {
  await section('Plain http', async () => {
    const plain = await fetch(`http://${base.hostname}/`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    }).catch((error) => error);
    if (plain instanceof Error) {
      warn(
        'http is not answered',
        'people who type the bare name get an error',
      );
    } else {
      check(
        'http redirects to https',
        plain.status >= 300 &&
          plain.status < 400 &&
          (plain.headers.get('location') ?? '').startsWith('https://'),
        `status ${plain.status}`,
      );
    }
  });
}

await section('The agent API', async () => {
  const mcp = await get('/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
  });
  check(
    '/mcp reaches the MCP server, which asks for a key',
    mcp.status === 401 && !/<html/i.test(mcp.text),
    `expected 401, got ${mcp.status}`,
  );
  const limited = (await get('/api/auth/providers')).headers;
  check(
    'rate limits are on',
    [...limited.keys()].some((name) => name.startsWith('x-ratelimit-')),
    'no X-RateLimit-* header on an API answer',
  );
});

await section('Live collaboration (WebSocket)', async () => {
  const url = `${origin.replace(/^http/, 'ws')}/ws/diagrams/00000000-0000-4000-8000-000000000000`;
  /** How a handshake ended: a close code, or why it never opened. */
  const knock = (from) =>
    new Promise((resolve) => {
      const socket = new WebSocket(url, {
        origin: from,
        handshakeTimeout: 15_000,
        rejectUnauthorized: !insecure,
      });
      const timer = setTimeout(() => {
        socket.terminate();
        resolve({ opened: false, detail: 'no answer within 15 s' });
      }, 16_000);
      let opened = false;
      socket.on('open', () => (opened = true));
      socket.on('unexpected-response', (_request, response) => {
        clearTimeout(timer);
        resolve({ opened: false, status: response.statusCode });
        socket.terminate();
      });
      socket.on('error', (error) => {
        clearTimeout(timer);
        resolve({ opened, detail: error.message });
      });
      socket.on('close', (code) => {
        clearTimeout(timer);
        resolve({ opened, code });
      });
    });

  // Not signed in: the connection is opened, then closed with the reason.
  const anonymous = await knock(origin);
  if (anonymous.code === 4401) {
    ok('WebSocket upgrades get through to the API');
  } else if (anonymous.status === 403) {
    fail(
      'the API refuses this address',
      `APP_URL (COMPOSE_APP_URL) is not ${origin}: live editing will not connect`,
    );
  } else {
    fail(
      'WebSocket upgrades get through to the API',
      anonymous.status
        ? `the handshake was answered with ${anonymous.status}: a proxy is not passing Upgrade on`
        : `${anonymous.detail ?? `closed with ${anonymous.code}`}`,
    );
  }

  const stranger = await knock('https://elsewhere.example');
  check(
    'pages from other sites cannot connect',
    stranger.status === 403,
    'a handshake from another origin was not refused',
  );
});

console.log(
  failed > 0
    ? `\n${failed} check(s) failed${warned ? `, ${warned} warning(s)` : ''}.`
    : `\nAll checks passed${warned ? ` (${warned} warning(s))` : ''}.`,
);
process.exit(failed > 0 ? 1 : 0);
