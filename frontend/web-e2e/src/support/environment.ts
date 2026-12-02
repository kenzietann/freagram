/** Ports and URLs of the private stack the e2e suite runs against. */
export const WEB_PORT = 4201;
export const API_PORT = 3001;
export const MOCK_OAUTH_PORT = 4011;
export const RENDERER_PORT = 3101;

export const APP_URL = `http://localhost:${WEB_PORT}`;
export const API_URL = `http://127.0.0.1:${API_PORT}`;
export const MOCK_OAUTH_URL = `http://127.0.0.1:${MOCK_OAUTH_PORT}`;
export const RENDERER_URL = `http://127.0.0.1:${RENDERER_PORT}`;
export const RENDERER_TOKEN = 'web-e2e-renderer-token-0123456789';

/** Same disposable database as the API e2e suite; the two never run at once. */
export const DATABASE_URL =
  process.env['TEST_DATABASE_URL'] ??
  'postgres://freagram:freagram@127.0.0.1:5434/freagram_test';
