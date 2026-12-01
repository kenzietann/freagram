import { randomUUID } from 'node:crypto';
import type { OAuthProvider } from '@freagram/shared';
import type { Test } from 'supertest';
import { as, signIn } from './auth-helpers';
import type { CookieJar } from './cookie-jar';
import {
  type MockOAuthServer,
  startMockOAuthServer,
} from './mock-oauth-server';
import { type TestApp, createTestApp } from './test-app';

/** A signed-in person, with request helpers that behave like their browser. */
export interface TestUser {
  id: string;
  email: string;
  name: string;
  jar: CookieJar;
  get(path: string): Test;
  post(path: string, body?: object): Test;
  patch(path: string, body?: object): Test;
  put(path: string, body?: object): Test;
  delete(path: string): Test;
}

export interface Harness {
  testApp: TestApp;
  oauth: MockOAuthServer;
  /**
   * Signs in a brand-new user and returns their session. The email is unique
   * unless `identity.email` says otherwise.
   */
  user(
    name?: string,
    provider?: OAuthProvider,
    identity?: { email?: string },
  ): Promise<TestUser>;
  close(): Promise<void>;
}

/**
 * The real application + a mock OAuth provider. Use one per spec file:
 *
 *   let h: Harness;
 *   beforeAll(async () => { h = await createHarness(); });
 *   afterAll(() => h.close());
 *   beforeEach(() => h.testApp.resetDatabase());
 */
export async function createHarness(
  env: Record<string, string | undefined> = {},
): Promise<Harness> {
  const oauth = await startMockOAuthServer();
  const testApp = await createTestApp({ ...oauth.env, ...env });

  return {
    testApp,
    oauth,
    async user(
      name = 'Ada Lovelace',
      provider: OAuthProvider = 'google',
      identity: { email?: string } = {},
    ) {
      const unique = randomUUID().slice(0, 8);
      const email = identity.email ?? `user-${unique}@example.com`;
      const { jar } = await signIn(testApp, provider, {
        sub: `${provider}-${unique}`,
        email,
        name,
      });
      const send = (
        method: 'get' | 'post' | 'patch' | 'put' | 'delete',
        path: string,
        body?: object,
      ) => {
        const request = as(testApp, jar, method, path);
        return body === undefined ? request : request.send(body);
      };
      const me = await send('get', '/api/v1/me');
      if (me.status !== 200) {
        throw new Error(`Sign-in failed for ${email}: ${me.status}`);
      }
      return {
        id: me.body.user.id as string,
        email,
        name,
        jar,
        get: (path) => send('get', path),
        post: (path, body) => send('post', path, body),
        patch: (path, body) => send('patch', path, body),
        put: (path, body) => send('put', path, body),
        delete: (path) => send('delete', path),
      };
    },
    async close() {
      await testApp.close();
      await oauth.close();
    },
  };
}
