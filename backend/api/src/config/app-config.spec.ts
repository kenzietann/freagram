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

  it('parses booleans and numbers from strings', () => {
    const config = AppConfig.fromEnv({
      ...base,
      API_PORT: '4010',
      DB_RUN_MIGRATIONS: 'true',
      DB_SSL: 'true',
      NODE_ENV: 'production',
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
});
