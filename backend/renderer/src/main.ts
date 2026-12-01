import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app/app.module';
import { configureApp } from './app/configure-app';
import { RendererConfig } from './config/renderer-config';

/**
 * The renderer is an internal service: it must only ever be reachable by the
 * API. It binds to loopback by default; the Docker image sets RENDERER_HOST
 * to 0.0.0.0 and relies on an internal-only Docker network plus the shared
 * RENDERER_TOKEN.
 */
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  configureApp(app);

  const config = app.get(RendererConfig);
  await app.listen(config.port, config.host);
  Logger.log(
    `Freagram renderer listening on http://${config.host}:${config.port} ` +
      `(${config.poolSize} page(s), ${config.timeoutMs} ms per diagram)`,
    'Bootstrap',
  );
  if (!config.token) {
    Logger.warn(
      'RENDERER_TOKEN is not set: anything that can reach this port can use the renderer',
      'Bootstrap',
    );
  }
}

bootstrap().catch((error: unknown) => {
  Logger.error(
    error instanceof Error ? error.message : String(error),
    undefined,
    'Bootstrap',
  );
  process.exit(1);
});
