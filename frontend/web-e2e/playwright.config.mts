import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';
import {
  API_PORT,
  API_URL,
  APP_URL,
  DATABASE_URL,
  MOCK_OAUTH_PORT,
  MOCK_OAUTH_URL,
  RENDERER_PORT,
  RENDERER_TOKEN,
  RENDERER_URL,
  WEB_PORT,
} from './src/support/environment.ts';

const isCI = !!process.env['CI'];

// The whole stack is on loopback: keep it away from any corporate HTTP proxy
// configured in the environment (it would break the readiness checks).
process.env['NO_PROXY'] ??= '127.0.0.1,localhost';
process.env['no_proxy'] ??= process.env['NO_PROXY'];

/**
 * End-to-end tests run against a complete, private stack on its own ports so
 * they can never touch a developer's running app or database:
 *
 *   mock OAuth provider  :4011   (stands in for Google and GitHub)
 *   renderer             :3101   (real headless Chromium, draws the pictures)
 *   API                  :3001   (real NestJS app, test PostgreSQL)
 *   web dev server       :4201   (proxies /api, /mcp, /ws to the API)
 *
 * Requires the disposable test database:  npm run test:db:up
 */
export default defineConfig({
  ...nxE2EPreset(import.meta.dirname, { testDir: './src' }),
  globalSetup: './src/support/global-setup.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  use: {
    baseURL: APP_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      name: 'mock-oauth',
      command: 'npx tsx backend/api/test/support/mock-oauth-cli.ts',
      url: `${MOCK_OAUTH_URL}/health`,
      cwd: workspaceRoot,
      reuseExistingServer: !isCI,
      env: { MOCK_OAUTH_PORT: String(MOCK_OAUTH_PORT) },
    },
    {
      name: 'renderer',
      command: 'npx nx build renderer && node dist/backend/renderer/main.js',
      url: `${RENDERER_URL}/health`,
      cwd: workspaceRoot,
      timeout: 180_000,
      reuseExistingServer: !isCI,
      env: {
        NODE_ENV: 'test',
        RENDERER_HOST: '127.0.0.1',
        RENDERER_PORT: String(RENDERER_PORT),
        RENDERER_TOKEN,
        RENDERER_POOL_SIZE: '2',
      },
    },
    {
      name: 'api',
      command: 'npx nx build api && node dist/backend/api/main.js',
      url: `${API_URL}/api/health`,
      cwd: workspaceRoot,
      timeout: 180_000,
      reuseExistingServer: !isCI,
      // Everything the API reads is set explicitly so that nothing leaks in
      // from a developer's .env (above all: not their DATABASE_URL).
      env: {
        NODE_ENV: 'test',
        API_PORT: String(API_PORT),
        API_HOST: '127.0.0.1',
        APP_URL,
        TRUST_PROXY_HOPS: '0',
        DATABASE_URL,
        DB_SSL: 'false',
        DB_RUN_MIGRATIONS: 'true',
        JWT_SECRET: 'web-e2e-secret-web-e2e-secret-web-e2e-secret',
        COOKIE_SECURE: 'true',
        RATE_LIMIT_PER_MINUTE: '1000000',
        RATE_LIMIT_AUTH_PER_MINUTE: '1000000',
        // Its own renderer, never the one a developer may run on 3100.
        RENDERER_URL,
        RENDERER_TOKEN,
        GOOGLE_CLIENT_ID: 'mock-google-client',
        GOOGLE_CLIENT_SECRET: 'mock-google-secret',
        GOOGLE_AUTHORIZATION_URL: `${MOCK_OAUTH_URL}/google/authorize`,
        GOOGLE_TOKEN_URL: `${MOCK_OAUTH_URL}/google/token`,
        GOOGLE_USERINFO_URL: `${MOCK_OAUTH_URL}/google/userinfo`,
        GITHUB_CLIENT_ID: 'mock-github-client',
        GITHUB_CLIENT_SECRET: 'mock-github-secret',
        GITHUB_AUTHORIZATION_URL: `${MOCK_OAUTH_URL}/github/authorize`,
        GITHUB_TOKEN_URL: `${MOCK_OAUTH_URL}/github/token`,
        GITHUB_USER_URL: `${MOCK_OAUTH_URL}/github/user`,
        GITHUB_EMAILS_URL: `${MOCK_OAUTH_URL}/github/user/emails`,
        // Email goes to the mock, which keeps it for the tests to read.
        REDIS_URL: process.env['TEST_REDIS_URL'] ?? 'redis://127.0.0.1:6380',
        RESEND_API_KEY: 're_mock_key',
        RESEND_API_URL: `${MOCK_OAUTH_URL}/resend`,
        EMAIL_FROM: 'Freagram <noreply@freagram.test>',
      },
    },
    {
      name: 'web',
      command: 'npx nx run web:serve:e2e',
      url: `http://localhost:${WEB_PORT}`,
      cwd: workspaceRoot,
      timeout: 180_000,
      reuseExistingServer: !isCI,
    },
  ],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
