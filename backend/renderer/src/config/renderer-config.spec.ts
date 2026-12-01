import { RendererConfig } from './renderer-config';

describe('RendererConfig', () => {
  it('has safe defaults for local development', () => {
    const config = RendererConfig.fromEnv({});
    expect(config).toMatchObject({
      host: '127.0.0.1',
      port: 3100,
      token: null,
      poolSize: 2,
      queueLimit: 32,
      timeoutMs: 15_000,
      pageMaxUses: 200,
      chromiumSandbox: 'auto',
      isProduction: false,
    });
  });

  it('reads every setting from the environment', () => {
    const config = RendererConfig.fromEnv({
      RENDERER_HOST: '0.0.0.0',
      RENDERER_PORT: '4000',
      RENDERER_TOKEN: 'a-long-shared-secret',
      RENDERER_POOL_SIZE: '4',
      RENDERER_QUEUE_LIMIT: '10',
      RENDERER_TIMEOUT_MS: '5000',
      RENDERER_PAGE_MAX_USES: '50',
      RENDERER_CHROMIUM_SANDBOX: 'false',
    });
    expect(config).toMatchObject({
      host: '0.0.0.0',
      port: 4000,
      token: 'a-long-shared-secret',
      poolSize: 4,
      queueLimit: 10,
      timeoutMs: 5000,
      pageMaxUses: 50,
      chromiumSandbox: false,
    });
  });

  it('treats empty variables as unset', () => {
    expect(RendererConfig.fromEnv({ RENDERER_TOKEN: '' }).token).toBeNull();
  });

  it('insists on a token in production', () => {
    expect(() => RendererConfig.fromEnv({ NODE_ENV: 'production' })).toThrow(
      /RENDERER_TOKEN: required in production/,
    );
    expect(
      RendererConfig.fromEnv({
        NODE_ENV: 'production',
        RENDERER_TOKEN: 'a-long-shared-secret',
      }).isProduction,
    ).toBe(true);
  });

  it('names what is wrong without repeating the value', () => {
    const attempt = () =>
      RendererConfig.fromEnv({
        RENDERER_POOL_SIZE: 'lots',
        RENDERER_TOKEN: 'short',
      });
    expect(attempt).toThrow(/RENDERER_POOL_SIZE/);
    expect(attempt).toThrow(/RENDERER_TOKEN/);
    expect(attempt).not.toThrow(/short/);
  });
});
