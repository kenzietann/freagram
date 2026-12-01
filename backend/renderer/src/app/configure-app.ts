import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * Diagram source travels inside a JSON string, so the transport limit is
 * larger than the 1 MB diagram limit (which the DTOs enforce on the value).
 */
const JSON_BODY_LIMIT = '3mb';

/** The HTTP pipeline, shared by `main.ts` and the tests. */
export function configureApp(app: NestExpressApplication): void {
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      // Never echo submitted values back: they are somebody's diagram.
      validationError: { target: false, value: false },
    }),
  );
  app.enableShutdownHooks();
}
