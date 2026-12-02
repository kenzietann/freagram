/**
 * Environment for the API e2e suite. These tests always run against a real
 * PostgreSQL (started by `npm run test:db:up`), never against a mock.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://freagram:freagram@127.0.0.1:5434/freagram_test';

/** The disposable Redis of docker-compose.test.yml, never a developer's own. */
export const TEST_REDIS_URL =
  process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6380';

export const TEST_APP_URL = 'http://localhost:4200';

export function applyTestEnv(): void {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.REDIS_URL = TEST_REDIS_URL;
  process.env.DB_RUN_MIGRATIONS = 'false';
  process.env.DB_SSL = 'false';
  process.env.APP_URL = TEST_APP_URL;
  process.env.JWT_SECRET = 'e2e-test-secret-e2e-test-secret-e2e-test-secret';
  // Keep the production cookie flags on so the tests can assert on them.
  process.env.COOKIE_SECURE = 'true';
  // Rate limits get their own focused tests; everywhere else they must not
  // interfere with a suite that fires hundreds of requests from one address.
  process.env.RATE_LIMIT_PER_MINUTE = '1000000';
  process.env.RATE_LIMIT_AUTH_PER_MINUTE = '1000000';
  process.env.RATE_LIMIT_RENDER_PER_MINUTE = '1000000';
  // Nothing listens here: suites that render point the API at a renderer of
  // their own (see support/renderer.ts).
  process.env.RENDERER_URL = 'http://127.0.0.1:9';
  process.env.RENDERER_TOKEN = 'e2e-renderer-token-0123456789';
}
