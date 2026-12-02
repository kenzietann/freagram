import { AppConfig } from './app-config';

const base = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(48),
};

describe('AppConfig', () => {
  it('applies defaults', () => {
    const config = AppConfig.fromEnv(base);
    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(3000);
    expect(config.appUrl).toBe('http://localhost:4200');
    expect(config.database.runMigrations).toBe(false);
    expect(config.database.ssl).toBe(false);
    expect(config.auth.cookieSecure).toBe(true);
    expect(config.auth.accessTokenTtlSeconds).toBe(900);
    expect(config.auth.refreshTokenTtlSeconds).toBe(30 * 24 * 60 * 60);
    expect(config.enabledOAuthProviders).toEqual([]);
  });

  it('sends no email without a key, and treats an empty key as none', () => {
    const none = AppConfig.fromEnv({
      ...base,
      RESEND_API_KEY: '',
      EMAIL_FROM: '',
    });
    expect(none.email.apiKey).toBeNull();
    // (No address can be made up for localhost.)
    expect(none.email.from).toBeNull();

    const live = AppConfig.fromEnv({
      ...base,
      APP_URL: 'https://diagrams.example.com',
      RESEND_API_KEY: 're_123',
    });
    expect(live.email).toEqual({
      apiKey: 're_123',
      apiUrl: 'https://api.resend.com',
      from: 'Freagram <noreply@diagrams.example.com>',
    });
  });

  it('parses booleans and numbers from strings', () => {
    const config = AppConfig.fromEnv({
      ...base,
      API_PORT: '4010',
      DB_RUN_MIGRATIONS: 'true',
      DB_SSL: 'true',
      NODE_ENV: 'production',
      RENDERER_TOKEN: 'r'.repeat(32),
    });
    expect(config.port).toBe(4010);
    expect(config.database.runMigrations).toBe(true);
    expect(config.database.ssl).toBe(true);
    expect(config.isProduction).toBe(true);
  });

  it('strips trailing slashes from APP_URL', () => {
    const config = AppConfig.fromEnv({
      ...base,
      APP_URL: 'https://example.com/',
    });
    expect(config.appUrl).toBe('https://example.com');
  });

  it('rejects a missing or non-postgres DATABASE_URL without echoing values', () => {
    expect(() => AppConfig.fromEnv({ JWT_SECRET: base.JWT_SECRET })).toThrow(
      /DATABASE_URL/,
    );
    let message = '';
    try {
      AppConfig.fromEnv({
        ...base,
        DATABASE_URL: 'mysql://secret-user:hunter2@host/db',
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/DATABASE_URL must be a postgres/);
    expect(message).not.toContain('hunter2');
  });

  it('requires a long JWT secret and refuses the dev placeholder in production', () => {
    expect(() =>
      AppConfig.fromEnv({ ...base, JWT_SECRET: 'too-short' }),
    ).toThrow(/JWT_SECRET must be at least 32 characters/);
    expect(() =>
      AppConfig.fromEnv({
        ...base,
        NODE_ENV: 'production',
        RENDERER_TOKEN: 'r'.repeat(32),
        JWT_SECRET: 'dev-only-secret-change-me-0123456789abcdef',
      }),
    ).toThrow(/development placeholder/);
  });

  it('enables an OAuth provider only when both id and secret are set', () => {
    const onlyId = AppConfig.fromEnv({ ...base, GOOGLE_CLIENT_ID: 'id' });
    expect(onlyId.enabledOAuthProviders).toEqual([]);

    const config = AppConfig.fromEnv({
      ...base,
      APP_URL: 'https://fg.example',
      GOOGLE_CLIENT_ID: 'gid',
      GOOGLE_CLIENT_SECRET: 'gsecret',
      GITHUB_CLIENT_ID: 'hid',
      GITHUB_CLIENT_SECRET: 'hsecret',
    });
    expect(config.enabledOAuthProviders).toEqual(['github', 'google']);
    expect(config.oauth.google?.callbackUrl).toBe(
      'https://fg.example/api/auth/google/callback',
    );
    expect(config.oauth.github?.callbackUrl).toBe(
      'https://fg.example/api/auth/github/callback',
    );
  });

  it('refuses plain-http OAuth endpoints (the dev mock) in production', () => {
    const mock = {
      ...base,
      GOOGLE_CLIENT_ID: 'mock',
      GOOGLE_CLIENT_SECRET: 'mock',
      GOOGLE_TOKEN_URL: 'http://127.0.0.1:4010/google/token',
    };
    expect(AppConfig.fromEnv(mock).oauth.google?.tokenUrl).toBe(
      'http://127.0.0.1:4010/google/token',
    );
    expect(() =>
      AppConfig.fromEnv({ ...mock, NODE_ENV: 'production' }),
    ).toThrow(/GOOGLE_TOKEN_URL: must use https in production/);
  });

  it('treats empty strings as unset', () => {
    const config = AppConfig.fromEnv({
      ...base,
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      API_PORT: '',
    });
    expect(config.enabledOAuthProviders).toEqual([]);
    expect(config.port).toBe(3000);
  });

  it('knows where the renderer is, and insists on its token in production', () => {
    const local = AppConfig.fromEnv(base);
    expect(local.renderer).toEqual({
      url: 'http://127.0.0.1:3100',
      token: null,
      requestTimeoutMs: 30_000,
    });
    expect(local.rateLimit.renderPerMinute).toBe(120);

    const deployed = AppConfig.fromEnv({
      ...base,
      RENDERER_URL: 'http://renderer:3100/',
      RENDERER_TOKEN: 'r'.repeat(32),
      RENDERER_REQUEST_TIMEOUT_MS: '5000',
    });
    expect(deployed.renderer).toEqual({
      url: 'http://renderer:3100',
      token: 'r'.repeat(32),
      requestTimeoutMs: 5000,
    });

    expect(() =>
      AppConfig.fromEnv({ ...base, NODE_ENV: 'production' }),
    ).toThrow(/RENDERER_TOKEN: required in production/);
    expect(() =>
      AppConfig.fromEnv({ ...base, RENDERER_TOKEN: 'short' }),
    ).toThrow(/RENDERER_TOKEN/);
  });

  it('has settings for live collaboration, and keeps them sensible', () => {
    expect(AppConfig.fromEnv(base).collab).toEqual({
      saveDelayMs: 1000,
      saveMaxWaitMs: 5000,
      accessCheckMs: 20_000,
      maxConnections: 10_000,
      maxConnectionsPerUser: 50,
    });

    const tuned = AppConfig.fromEnv({
      ...base,
      COLLAB_SAVE_DELAY_MS: '3000',
      // Shorter than a single pause: a pause is the least anyone waits.
      COLLAB_SAVE_MAX_WAIT_MS: '1000',
      COLLAB_ACCESS_CHECK_SECONDS: '5',
      COLLAB_MAX_CONNECTIONS: '100',
      COLLAB_MAX_CONNECTIONS_PER_USER: '4',
    });
    expect(tuned.collab).toEqual({
      saveDelayMs: 3000,
      saveMaxWaitMs: 3000,
      accessCheckMs: 5000,
      maxConnections: 100,
      maxConnectionsPerUser: 4,
    });

    expect(() =>
      AppConfig.fromEnv({ ...base, COLLAB_MAX_CONNECTIONS_PER_USER: '0' }),
    ).toThrow(/COLLAB_MAX_CONNECTIONS_PER_USER/);
  });
});
