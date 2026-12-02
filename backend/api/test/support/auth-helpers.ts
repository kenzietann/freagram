import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '@freagram/shared';
import type { OAuthProvider } from '@freagram/shared';
import request, { type Response, type Test } from 'supertest';
import { CookieJar } from './cookie-jar';
import { type MockIdentity, encodeIdentity } from './mock-oauth-server';
import type { TestApp } from './test-app';
import { TEST_APP_URL } from './test-env';

export interface SignInOptions {
  /** Reuse a jar to act as a browser that is already signed in. */
  jar?: CookieJar;
  returnTo?: string;
  /** Start the "connect another provider" flow instead of a sign-in. */
  link?: boolean;
  /** Make the provider answer with `error=access_denied`. */
  deny?: boolean;
  /** Tamper with the state parameter on the way back. */
  overrideState?: string;
  /** Drop the state cookie before the callback (a different browser). */
  dropStateCookie?: boolean;
  /**
   * Leave the sign-up page's privacy box unticked (a sign-in from the
   * sign-in page). A first sign-in then makes no account.
   */
  withoutPrivacy?: boolean;
}

export interface SignInResult {
  jar: CookieJar;
  /** Final response of the flow: the redirect issued by the callback. */
  response: Response;
  /** Where the browser ends up, relative to the app origin. */
  landedOn: string;
}

function toAppPath(location: string): string {
  return location.startsWith(TEST_APP_URL)
    ? location.slice(TEST_APP_URL.length) || '/'
    : location;
}

/**
 * Drives a complete OAuth sign-in the way a browser would: start at the API,
 * follow the redirect to the (mock) provider, approve as `identity`, and
 * follow the redirect back to the API callback.
 */
export async function signIn(
  testApp: TestApp,
  provider: OAuthProvider,
  identity: MockIdentity,
  options: SignInOptions = {},
): Promise<SignInResult> {
  const jar = options.jar ?? new CookieJar();
  const server = testApp.app.getHttpServer();

  const query = new URLSearchParams();
  if (options.returnTo) query.set('returnTo', options.returnTo);
  if (!options.link && !options.withoutPrivacy)
    query.set('privacy', 'accepted');
  const startPath =
    `/api/auth/${provider}${options.link ? '/link' : ''}` +
    (query.size ? `?${query}` : '');
  const start = await request(server)
    .get(startPath)
    .set('Cookie', jar.header(startPath));
  jar.store(start);
  if (start.status !== 302) {
    throw new Error(
      `Expected a redirect from ${startPath}, got ${start.status}`,
    );
  }
  const providerUrl = new URL(start.headers['location'] as string);
  if (providerUrl.origin === new URL(TEST_APP_URL).origin) {
    // The API refused before reaching the provider (e.g. provider disabled).
    return {
      jar,
      response: start,
      landedOn: toAppPath(providerUrl.toString()),
    };
  }

  if (options.deny) providerUrl.searchParams.set('mock_error', 'access_denied');
  else providerUrl.searchParams.set('mock_identity', encodeIdentity(identity));
  const consent = await fetch(providerUrl, { redirect: 'manual' });
  const callbackUrl = new URL(consent.headers.get('location') as string);
  if (options.overrideState !== undefined) {
    callbackUrl.searchParams.set('state', options.overrideState);
  }
  if (options.dropStateCookie) jar.delete('fg_oauth_state');

  const callbackPath = `${callbackUrl.pathname}${callbackUrl.search}`;
  const response = await request(server)
    .get(callbackPath)
    .set('Cookie', jar.header(callbackPath));
  jar.store(response);

  return {
    jar,
    response,
    landedOn: toAppPath((response.headers['location'] as string) ?? ''),
  };
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** A request carrying the jar's cookies, like a same-origin browser request. */
export function as(
  testApp: TestApp,
  jar: CookieJar,
  method: Method,
  path: string,
  options: { csrf?: boolean | string } = {},
): Test {
  let test = request(testApp.app.getHttpServer())
    [method](path)
    .set('Cookie', jar.header(path));
  const csrf = options.csrf ?? method !== 'get';
  if (typeof csrf === 'string') {
    test = test.set(CSRF_HEADER_NAME, csrf);
  } else if (csrf) {
    test = test.set(CSRF_HEADER_NAME, jar.value(CSRF_COOKIE_NAME) ?? '');
  }
  return test;
}
