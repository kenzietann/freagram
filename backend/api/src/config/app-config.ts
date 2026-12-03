import type { OAuthProvider } from '@freagram/shared';
import { z } from 'zod';

const DEV_JWT_SECRET_PLACEHOLDER = 'dev-only-secret-change-me-0123456789abcdef';

const optionalUrl = z.url().optional();

const OAUTH_ENDPOINT_KEYS = [
  'GOOGLE_AUTHORIZATION_URL',
  'GOOGLE_TOKEN_URL',
  'GOOGLE_USERINFO_URL',
  'GITHUB_AUTHORIZATION_URL',
  'GITHUB_TOKEN_URL',
  'GITHUB_USER_URL',
  'GITHUB_EMAILS_URL',
] as const;

/**
 * Every environment variable the API reads is declared here. Nothing else in
 * the codebase should touch `process.env` directly — inject {@link AppConfig}.
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  API_HOST: z.string().min(1).default('0.0.0.0'),
  /** Public origin of the web app, e.g. https://freagram.example.com */
  APP_URL: z.url().default('http://localhost:4200'),
  /** Number of reverse proxies in front of the API (for correct client IPs). */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),

  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (value) => /^postgres(ql)?:\/\//.test(value),
      'DATABASE_URL must be a postgres:// connection string',
    ),
  DB_SSL: z.stringbool().default(false),
  DB_RUN_MIGRATIONS: z.stringbool().default(false),
  DB_POOL_SIZE: z.coerce.number().int().min(1).max(200).default(10),

  /** Signs access tokens, CSRF tokens and OAuth state. */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(3600)
    .default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** Only disable for plain-http local development in browsers that need it. */
  COOKIE_SECURE: z.stringbool().default(true),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),

  // Endpoint overrides: used by the test suites to point the real Passport
  // strategies at a mock provider (and usable for GitHub Enterprise).
  GOOGLE_AUTHORIZATION_URL: optionalUrl,
  GOOGLE_TOKEN_URL: optionalUrl,
  GOOGLE_USERINFO_URL: optionalUrl,
  GITHUB_AUTHORIZATION_URL: optionalUrl,
  GITHUB_TOKEN_URL: optionalUrl,
  GITHUB_USER_URL: optionalUrl,
  GITHUB_EMAILS_URL: optionalUrl,

  // Sign-ups waiting for their address to be confirmed live in Redis, and
  // expire after this many hours.
  REDIS_URL: z.string().min(1).default('redis://127.0.0.1:6379'),
  SIGNUP_CONFIRM_HOURS: z.coerce.number().min(0.1).max(720).default(24),

  // Email (password resets, address checks, invitations), through Resend.
  // Without a key no email is sent; in development the links are logged.
  // (Docker Compose passes an unset variable as an empty string: none.)
  RESEND_API_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  RESEND_API_URL: z.url().default('https://api.resend.com'),
  EMAIL_FROM: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(3).max(320).optional(),
  ),

  /** AI apps that connect to the MCP server by signing in (OAuth). */
  OAUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(86_400)
    .default(3600),
  OAUTH_REFRESH_TOKEN_TTL_DAYS: z.coerce
    .number()
    .int()
    .min(1)
    .max(365)
    .default(30),
  /**
   * Lets the API read client metadata documents from plain-http and private
   * addresses. For the test suites only: refused outside NODE_ENV=test.
   */
  OAUTH_CLIENT_METADATA_ALLOW_PRIVATE: z.stringbool().default(false),

  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(600),
  RATE_LIMIT_AUTH_PER_MINUTE: z.coerce.number().int().min(1).default(30),
  /** Drawing a diagram costs far more than serving JSON: its own budget. */
  RATE_LIMIT_RENDER_PER_MINUTE: z.coerce.number().int().min(1).default(120),

  /** The internal renderer service (never a public address). */
  RENDERER_URL: z.url().default('http://127.0.0.1:3100'),
  /** Shared secret sent to the renderer. Required in production. */
  RENDERER_TOKEN: z.string().min(16).optional(),
  /** How long the API waits for the renderer before giving up. */
  RENDERER_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(300_000)
    .default(30_000),

  /** Live collaboration: edits are saved this long after the last keystroke… */
  COLLAB_SAVE_DELAY_MS: z.coerce
    .number()
    .int()
    .min(10)
    .max(60_000)
    .default(1000),
  /** …and never later than this after the first unsaved one. */
  COLLAB_SAVE_MAX_WAIT_MS: z.coerce
    .number()
    .int()
    .min(10)
    .max(300_000)
    .default(5000),
  /** How often open live connections are re-checked against sessions and sharing. */
  COLLAB_ACCESS_CHECK_SECONDS: z.coerce
    .number()
    .int()
    .min(1)
    .max(3600)
    .default(20),
  /** Anti-abuse caps on open live connections: in total, and per person. */
  COLLAB_MAX_CONNECTIONS: z.coerce.number().int().min(1).default(10_000),
  COLLAB_MAX_CONNECTIONS_PER_USER: z.coerce.number().int().min(1).default(50),
});

export type Env = z.infer<typeof envSchema>;

export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  authorizationUrl?: string;
  tokenUrl?: string;
  userProfileUrl?: string;
  userEmailUrl?: string;
}

export class AppConfig {
  readonly nodeEnv: Env['NODE_ENV'];
  readonly isProduction: boolean;
  readonly isTest: boolean;
  readonly port: number;
  readonly host: string;
  readonly appUrl: string;
  readonly trustProxyHops: number;
  readonly database: {
    readonly url: string;
    readonly ssl: boolean;
    readonly runMigrations: boolean;
    readonly poolSize: number;
  };
  readonly auth: {
    readonly jwtSecret: string;
    readonly accessTokenTtlSeconds: number;
    readonly refreshTokenTtlSeconds: number;
    readonly cookieSecure: boolean;
  };
  readonly oauth: Readonly<Partial<Record<OAuthProvider, OAuthProviderConfig>>>;
  /** Freagram's own authorization server, for the MCP server. */
  readonly oauthServer: {
    /** The issuer: the app's origin. */
    readonly issuer: string;
    /** The MCP server, as a resource (RFC 8707): what tokens are for. */
    readonly resource: string;
    readonly accessTokenTtlSeconds: number;
    readonly refreshTokenTtlSeconds: number;
    readonly allowPrivateMetadataHosts: boolean;
  };
  readonly redisUrl: string;
  /** How long a sign-up waits for its address to be confirmed. */
  readonly signupConfirmSeconds: number;
  readonly email: {
    readonly apiKey: string | null;
    readonly apiUrl: string;
    /** `Name <address>`; null when there is nobody to send as. */
    readonly from: string | null;
  };
  readonly rateLimit: {
    readonly perMinute: number;
    readonly authPerMinute: number;
    readonly renderPerMinute: number;
  };
  readonly renderer: {
    readonly url: string;
    readonly token: string | null;
    readonly requestTimeoutMs: number;
  };
  readonly collab: {
    readonly saveDelayMs: number;
    readonly saveMaxWaitMs: number;
    readonly accessCheckMs: number;
    readonly maxConnections: number;
    readonly maxConnectionsPerUser: number;
  };

  constructor(env: Env) {
    this.nodeEnv = env.NODE_ENV;
    this.isProduction = env.NODE_ENV === 'production';
    this.isTest = env.NODE_ENV === 'test';
    this.port = env.API_PORT;
    this.host = env.API_HOST;
    this.appUrl = env.APP_URL.replace(/\/+$/, '');
    this.trustProxyHops = env.TRUST_PROXY_HOPS;
    this.database = {
      url: env.DATABASE_URL,
      ssl: env.DB_SSL,
      runMigrations: env.DB_RUN_MIGRATIONS,
      poolSize: env.DB_POOL_SIZE,
    };
    this.auth = {
      jwtSecret: env.JWT_SECRET,
      accessTokenTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
      refreshTokenTtlSeconds: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
      cookieSecure: env.COOKIE_SECURE,
    };

    const oauth: Partial<Record<OAuthProvider, OAuthProviderConfig>> = {};
    if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
      oauth.google = {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        callbackUrl: `${this.appUrl}/api/auth/google/callback`,
        authorizationUrl: env.GOOGLE_AUTHORIZATION_URL,
        tokenUrl: env.GOOGLE_TOKEN_URL,
        userProfileUrl: env.GOOGLE_USERINFO_URL,
      };
    }
    if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
      oauth.github = {
        clientId: env.GITHUB_CLIENT_ID,
        clientSecret: env.GITHUB_CLIENT_SECRET,
        callbackUrl: `${this.appUrl}/api/auth/github/callback`,
        authorizationUrl: env.GITHUB_AUTHORIZATION_URL,
        tokenUrl: env.GITHUB_TOKEN_URL,
        userProfileUrl: env.GITHUB_USER_URL,
        userEmailUrl: env.GITHUB_EMAILS_URL,
      };
    }
    this.oauth = oauth;
    this.oauthServer = {
      issuer: this.appUrl,
      resource: `${this.appUrl}/mcp`,
      accessTokenTtlSeconds: env.OAUTH_ACCESS_TOKEN_TTL_SECONDS,
      refreshTokenTtlSeconds: env.OAUTH_REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
      allowPrivateMetadataHosts:
        env.NODE_ENV === 'test' && env.OAUTH_CLIENT_METADATA_ALLOW_PRIVATE,
    };

    // Sent as noreply@ the app's own domain, unless said otherwise (and never
    // from localhost, which no mail server would accept).
    const host = new URL(this.appUrl).hostname;
    const ownAddress =
      host === 'localhost' ||
      /^[\d.]+$/.test(host) ||
      host.endsWith('.localhost')
        ? null
        : `Freagram <noreply@${host}>`;
    this.redisUrl = env.REDIS_URL;
    this.signupConfirmSeconds = Math.round(env.SIGNUP_CONFIRM_HOURS * 3600);
    this.email = {
      apiKey: env.RESEND_API_KEY ?? null,
      apiUrl: env.RESEND_API_URL.replace(/\/+$/, ''),
      from: env.EMAIL_FROM ?? ownAddress,
    };

    this.rateLimit = {
      perMinute: env.RATE_LIMIT_PER_MINUTE,
      authPerMinute: env.RATE_LIMIT_AUTH_PER_MINUTE,
      renderPerMinute: env.RATE_LIMIT_RENDER_PER_MINUTE,
    };
    this.renderer = {
      url: env.RENDERER_URL.replace(/\/+$/, ''),
      token: env.RENDERER_TOKEN ?? null,
      requestTimeoutMs: env.RENDERER_REQUEST_TIMEOUT_MS,
    };
    this.collab = {
      saveDelayMs: env.COLLAB_SAVE_DELAY_MS,
      // A stream of keystrokes is never held back longer than a single pause.
      saveMaxWaitMs: Math.max(
        env.COLLAB_SAVE_MAX_WAIT_MS,
        env.COLLAB_SAVE_DELAY_MS,
      ),
      accessCheckMs: env.COLLAB_ACCESS_CHECK_SECONDS * 1000,
      maxConnections: env.COLLAB_MAX_CONNECTIONS,
      maxConnectionsPerUser: env.COLLAB_MAX_CONNECTIONS_PER_USER,
    };
  }

  get enabledOAuthProviders(): OAuthProvider[] {
    return (Object.keys(this.oauth) as OAuthProvider[]).sort();
  }

  /**
   * Parses and validates the environment. Throws a readable error that lists
   * every invalid variable by name (values are never echoed back).
   */
  static fromEnv(source: Record<string, string | undefined> = process.env) {
    // Treat `KEY=` in a .env file the same as the key being absent.
    const cleaned: Record<string, string | undefined> = {};
    for (const [key, value] of Object.entries(source)) {
      cleaned[key] = value === '' ? undefined : value;
    }

    const parsed = envSchema.safeParse(cleaned);
    if (!parsed.success) {
      const problems = parsed.error.issues
        .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      throw new Error(`Invalid environment configuration:\n${problems}`);
    }

    const env = parsed.data;
    if (env.NODE_ENV === 'production') {
      // The endpoint overrides exist for tests and self-hosted providers. A
      // plain-http provider in production would leak authorization codes
      // (and usually means the development mock was left switched on).
      const insecure = OAUTH_ENDPOINT_KEYS.filter((key) =>
        env[key]?.startsWith('http://'),
      );
      if (insecure.length > 0) {
        throw new Error(
          'Invalid environment configuration:\n' +
            insecure
              .map((key) => `  - ${key}: must use https in production`)
              .join('\n'),
        );
      }
      if (!env.RENDERER_TOKEN) {
        throw new Error(
          'Invalid environment configuration:\n' +
            '  - RENDERER_TOKEN: required in production (the same value as ' +
            'in the renderer); generate one with `openssl rand -hex 32`',
        );
      }
      if (env.JWT_SECRET === DEV_JWT_SECRET_PLACEHOLDER) {
        throw new Error(
          'Invalid environment configuration:\n' +
            '  - JWT_SECRET: still set to the development placeholder; ' +
            'generate one with `openssl rand -base64 48`',
        );
      }
    }
    return new AppConfig(env);
  }
}
