import { RequestMethod, ValidationPipe } from '@nestjs/common';
import {
  MCP_PATH,
  OAUTH_AUTHORIZATION_SERVER_METADATA_PATH,
  OAUTH_PROTECTED_RESOURCE_METADATA_PATH,
  OAUTH_REVOKE_PATH,
  OAUTH_TOKEN_PATH,
} from '@freagram/shared';
import { urlencoded } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { ApiExceptionFilter } from '../common/api-exception.filter';
import type { AppConfig } from '../config/app-config';
import { setupOpenApi } from './openapi';

export const GLOBAL_PREFIX = 'api';

/**
 * JSON bodies carry diagram source inside a JSON string, so the transport
 * limit is larger than the 1 MB diagram limit to leave room for escaping.
 * The diagram limit itself is enforced on the decoded value by the DTOs.
 */
export const JSON_BODY_LIMIT = '3mb';

/** The paths an AI app's own code may call from a web page (MCP Inspector…). */
function isForApps(path: string): boolean {
  return (
    path === MCP_PATH ||
    path.startsWith('/.well-known/oauth-') ||
    path === OAUTH_TOKEN_PATH ||
    path === OAUTH_REVOKE_PATH ||
    path === '/api/oauth/register'
  );
}

/**
 * Cross-origin access to the MCP server and its OAuth endpoints. Safe to
 * give to any origin: none of them takes cookies (credentials are never
 * allowed), only a bearer token or the OAuth client's own credentials.
 */
function openToApps(request: Request, response: Response, next: NextFunction) {
  if (!isForApps(request.path)) return next();
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader(
    'Access-Control-Expose-Headers',
    'WWW-Authenticate, Mcp-Session-Id, Mcp-Protocol-Version',
  );
  if (request.method === 'OPTIONS') {
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    response.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
    );
    response.setHeader('Access-Control-Max-Age', '86400');
    response.status(204).end();
    return;
  }
  next();
}

/**
 * Everything that shapes the HTTP pipeline lives here so that `main.ts` and
 * the e2e tests run exactly the same application.
 */
export function configureApp(
  app: NestExpressApplication,
  config: AppConfig,
): void {
  // Everything lives under /api — except the MCP endpoint, which agents are
  // told to find at /mcp, and the OAuth documents that describe it, which
  // have their standard addresses.
  app.setGlobalPrefix(GLOBAL_PREFIX, {
    exclude: [
      { path: 'mcp', method: RequestMethod.ALL },
      ...[
        OAUTH_PROTECTED_RESOURCE_METADATA_PATH,
        `${OAUTH_PROTECTED_RESOURCE_METADATA_PATH}${MCP_PATH}`,
        OAUTH_AUTHORIZATION_SERVER_METADATA_PATH,
      ].map((path) => ({ path: path.slice(1), method: RequestMethod.GET })),
    ],
  });
  app.set('trust proxy', config.trustProxyHops);
  app.use(helmet());
  // Everything the API returns is somebody's data, and it changes under the
  // reader's feet (sharing can be revoked at any moment): never cache it.
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(cookieParser());
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  // OAuth token and revocation requests are forms (RFC 6749): parsed there
  // and nowhere else.
  for (const path of [OAUTH_TOKEN_PATH, OAUTH_REVOKE_PATH]) {
    app.use(path, urlencoded({ extended: false, limit: '16kb' }));
  }
  app.use(openToApps);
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
  setupOpenApi(app);
  app.enableShutdownHooks();
}
