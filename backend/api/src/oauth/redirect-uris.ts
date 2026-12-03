/**
 * Where an authorization server may send a browser back to, and how a
 * requested address is matched against the ones an app registered.
 *
 * As the MCP authorization spec and OAuth 2.1 require: https anywhere, or
 * plain http to the machine itself (an app on the person's own computer,
 * RFC 8252); nothing else. Matching is exact — except that a loopback
 * address may use any port, because native apps take whichever is free.
 */

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const MAX_URI_LENGTH = 2048;

export function isLoopbackHttp(url: URL): boolean {
  return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname);
}

/** Null if `value` may be a redirect URI; otherwise why not. */
export function redirectUriProblem(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) {
    return 'A redirect URI must be a non-empty string.';
  }
  if (value.length > MAX_URI_LENGTH) return 'A redirect URI is too long.';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'A redirect URI must be an absolute URL.';
  }
  if (url.hash || value.includes('#')) {
    return 'A redirect URI must not have a fragment.';
  }
  if (url.username || url.password) {
    return 'A redirect URI must not carry credentials.';
  }
  if (url.protocol === 'https:') return null;
  if (isLoopbackHttp(url)) return null;
  return 'A redirect URI must use https, or http to localhost.';
}

function withoutPort(url: URL): string {
  const copy = new URL(url.toString());
  copy.port = '';
  return copy.toString();
}

/** Whether `requested` is one of `registered`, by the rules above. */
export function matchesRedirectUri(
  requested: string,
  registered: readonly string[],
): boolean {
  if (registered.includes(requested)) return true;
  let url: URL;
  try {
    url = new URL(requested);
  } catch {
    return false;
  }
  if (!isLoopbackHttp(url)) return false;
  const wanted = withoutPort(url);
  return registered.some((candidate) => {
    try {
      const other = new URL(candidate);
      return isLoopbackHttp(other) && withoutPort(other) === wanted;
    } catch {
      return false;
    }
  });
}

/**
 * The form two resource identifiers are compared in (RFC 8707, and the MCP
 * spec's "canonical URI"): scheme and host in lower case (the URL parser
 * does that), no default port, no fragment, no trailing slash.
 */
export function canonicalResource(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  url.hash = '';
  const text = url.toString();
  return text.endsWith('/') ? text.replace(/\/+$/, '') : text;
}
