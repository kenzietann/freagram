/**
 * A small browser-like cookie jar for supertest.
 *
 * supertest's own agent refuses to send `Secure` cookies over the plain-http
 * test server, and it hides the attributes we want to assert on. This jar
 * keeps every attribute, honours `Path`, and treats the connection as secure.
 */
export interface StoredCookie {
  name: string;
  value: string;
  path: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: string | null;
  maxAge: number | null;
}

interface ResponseLike {
  headers: Record<string, unknown>;
}

export class CookieJar {
  private readonly cookies = new Map<string, StoredCookie>();

  /** Records the Set-Cookie headers of a response (like a browser would). */
  store(response: ResponseLike): this {
    const header = response.headers['set-cookie'];
    const lines = Array.isArray(header)
      ? (header as string[])
      : typeof header === 'string'
        ? [header]
        : [];
    for (const line of lines) {
      const cookie = parseSetCookie(line);
      if (!cookie) continue;
      const expired =
        cookie.value === '' || cookie.maxAge === 0 || cookie.expired;
      if (expired) {
        this.cookies.delete(cookie.name);
      } else {
        this.cookies.set(cookie.name, cookie);
      }
    }
    return this;
  }

  /** The Cookie header a browser would send for a request to `path`. */
  header(path: string): string {
    const pathname = path.split('?')[0];
    return [...this.cookies.values()]
      .filter((cookie) => pathMatches(pathname, cookie.path))
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join('; ');
  }

  get(name: string): StoredCookie | undefined {
    return this.cookies.get(name);
  }

  value(name: string): string | undefined {
    return this.cookies.get(name)?.value;
  }

  set(name: string, value: string, path = '/'): void {
    this.cookies.set(name, {
      name,
      value,
      path,
      httpOnly: false,
      secure: false,
      sameSite: null,
      maxAge: null,
    });
  }

  delete(name: string): void {
    this.cookies.delete(name);
  }

  names(): string[] {
    return [...this.cookies.keys()].sort();
  }

  clone(): CookieJar {
    const copy = new CookieJar();
    for (const cookie of this.cookies.values()) {
      copy.cookies.set(cookie.name, { ...cookie });
    }
    return copy;
  }
}

function pathMatches(requestPath: string, cookiePath: string): boolean {
  if (cookiePath === '/' || requestPath === cookiePath) return true;
  const prefix = cookiePath.endsWith('/') ? cookiePath : `${cookiePath}/`;
  return requestPath.startsWith(prefix);
}

function parseSetCookie(
  line: string,
): (StoredCookie & { expired: boolean }) | null {
  const [pair, ...attributes] = line.split(';').map((part) => part.trim());
  const separator = pair.indexOf('=');
  if (separator <= 0) return null;
  const cookie: StoredCookie & { expired: boolean } = {
    name: pair.slice(0, separator),
    value: decodeURIComponent(pair.slice(separator + 1)),
    path: '/',
    httpOnly: false,
    secure: false,
    sameSite: null,
    maxAge: null,
    expired: false,
  };
  for (const attribute of attributes) {
    const [rawKey, ...rest] = attribute.split('=');
    const key = rawKey.toLowerCase();
    const value = rest.join('=');
    if (key === 'path') cookie.path = value || '/';
    else if (key === 'httponly') cookie.httpOnly = true;
    else if (key === 'secure') cookie.secure = true;
    else if (key === 'samesite') cookie.sameSite = value;
    else if (key === 'max-age') cookie.maxAge = Number(value);
    else if (key === 'expires') {
      cookie.expired = new Date(value).getTime() <= Date.now();
    }
  }
  return cookie;
}
