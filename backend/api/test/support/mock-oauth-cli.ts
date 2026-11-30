/**
 * Runs the mock OAuth provider as a standalone process.
 *
 *   npm run dev:mock-oauth            # http://127.0.0.1:4010
 *
 * Lets you sign in locally (and lets Playwright sign in) without creating
 * real Google or GitHub OAuth apps. Point the API at it with the variables
 * printed below (see the "Sign in without OAuth apps" section of the README).
 * Development and tests only — it approves anyone as anyone.
 */
import { startMockOAuthServer } from './mock-oauth-server';

const port = Number(process.env.MOCK_OAUTH_PORT ?? 4010);

startMockOAuthServer(port)
  .then((server) => {
    console.warn(`Mock OAuth provider listening on ${server.url}`);
    console.warn('Add these to .env to use it (development only):\n');
    for (const [key, value] of Object.entries(server.env)) {
      console.warn(`${key}=${value}`);
    }
    const shutdown = () => {
      void server.close().finally(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
