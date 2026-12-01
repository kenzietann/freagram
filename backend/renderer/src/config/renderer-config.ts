import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  RENDERER_PORT: z.coerce.number().int().min(0).max(65535).default(3100),
  /** Loopback unless told otherwise: this service must never be public. */
  RENDERER_HOST: z.string().min(1).default('127.0.0.1'),
  /**
   * Shared secret the API sends with every request. Optional for local
   * development on loopback; required in production.
   */
  RENDERER_TOKEN: z.string().min(16).optional(),
  /** Diagrams drawn at the same time (each one is a browser page). */
  RENDERER_POOL_SIZE: z.coerce.number().int().min(1).max(32).default(2),
  /** Jobs allowed to wait for a free page before new ones are refused. */
  RENDERER_QUEUE_LIMIT: z.coerce.number().int().min(0).max(1000).default(32),
  /** Longest a single diagram may take, in milliseconds. */
  RENDERER_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(120_000)
    .default(15_000),
  /** A page is replaced after this many diagrams, as a matter of hygiene. */
  RENDERER_PAGE_MAX_USES: z.coerce.number().int().min(1).default(200),
  /**
   * Chromium's own process sandbox: `auto` uses it where the host allows it,
   * `true` insists on it, `false` turns it off (only do that inside a locked
   * down container — see the Dockerfile).
   */
  RENDERER_CHROMIUM_SANDBOX: z.enum(['auto', 'true', 'false']).default('auto'),
});

export type RendererEnv = z.infer<typeof envSchema>;

/** Everything the renderer reads from the environment. */
export class RendererConfig {
  readonly isProduction: boolean;
  readonly port: number;
  readonly host: string;
  readonly token: string | null;
  readonly poolSize: number;
  readonly queueLimit: number;
  readonly timeoutMs: number;
  readonly pageMaxUses: number;
  readonly chromiumSandbox: 'auto' | boolean;

  constructor(env: RendererEnv) {
    this.isProduction = env.NODE_ENV === 'production';
    this.port = env.RENDERER_PORT;
    this.host = env.RENDERER_HOST;
    this.token = env.RENDERER_TOKEN ?? null;
    this.poolSize = env.RENDERER_POOL_SIZE;
    this.queueLimit = env.RENDERER_QUEUE_LIMIT;
    this.timeoutMs = env.RENDERER_TIMEOUT_MS;
    this.pageMaxUses = env.RENDERER_PAGE_MAX_USES;
    this.chromiumSandbox =
      env.RENDERER_CHROMIUM_SANDBOX === 'auto'
        ? 'auto'
        : env.RENDERER_CHROMIUM_SANDBOX === 'true';
  }

  /**
   * Parses and validates the environment. Throws a readable error naming
   * every invalid variable (values are never echoed back).
   */
  static fromEnv(
    source: Record<string, string | undefined> = process.env,
  ): RendererConfig {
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
    if (parsed.data.NODE_ENV === 'production' && !parsed.data.RENDERER_TOKEN) {
      throw new Error(
        'Invalid environment configuration:\n' +
          '  - RENDERER_TOKEN: required in production (the same value as in the API)',
      );
    }
    return new RendererConfig(parsed.data);
  }
}
