import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ApiExceptionFilter } from '../common/api-exception.filter';
import type { AppConfig } from '../config/app-config';

export const GLOBAL_PREFIX = 'api';

/**
 * JSON bodies carry diagram source inside a JSON string, so the transport
 * limit is larger than the 1 MB diagram limit to leave room for escaping.
 * The diagram limit itself is enforced on the decoded value by the DTOs.
 */
export const JSON_BODY_LIMIT = '3mb';

/**
 * Everything that shapes the HTTP pipeline lives here so that `main.ts` and
 * the e2e tests run exactly the same application.
 */
export function configureApp(
  app: NestExpressApplication,
  config: AppConfig,
): void {
  app.setGlobalPrefix(GLOBAL_PREFIX);
  app.set('trust proxy', config.trustProxyHops);
  app.use(helmet());
  app.use(cookieParser());
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // Never echo submitted values back in validation errors: they may
      // contain diagram source or credentials.
      validationError: { target: false, value: false },
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();
}
