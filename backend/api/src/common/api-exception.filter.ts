import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorBody } from '@freagram/shared';
import type { Request, Response } from 'express';

/**
 * The route a request was for, as it is declared (`/api/v1/shared/:token`),
 * not as it was called: what stands in for `:token` is the secret of a share
 * link, and ids say whose data it was. Neither belongs in a log.
 */
export function routeOf(request: Request): string {
  const route: unknown = (request as { route?: { path?: unknown } }).route
    ?.path;
  return typeof route === 'string' ? route : '(no route)';
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  412: 'precondition_failed',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'unprocessable',
  429: 'rate_limited',
  503: 'service_unavailable',
};

/**
 * Gives every error the same JSON shape (`ApiErrorBody`) with a stable,
 * machine-readable `code` — agents branch on it, people read `message`.
 *
 * Unexpected errors are logged with their message and stack only. Request
 * bodies, headers and cookies are never logged: they can contain diagram
 * source, API keys and session tokens.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();

    if (response.headersSent) return;

    const body = this.toBody(exception, request);
    if (body.statusCode === 401) {
      // How to authenticate. (`Bearer` never makes a browser show a prompt.)
      // (Unless the route already said more: the MCP server's OAuth challenge.)
      if (!response.getHeader('WWW-Authenticate')) {
        response.setHeader('WWW-Authenticate', 'Bearer realm="Freagram"');
      }
    }
    response.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown, request: Request): ApiErrorBody {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const payload = exception.getResponse();
      const record =
        typeof payload === 'object' && payload !== null
          ? (payload as Record<string, unknown>)
          : {};

      const rawMessage = record['message'] ?? exception.message;
      const details = Array.isArray(rawMessage)
        ? rawMessage.map(String)
        : undefined;
      const message = details
        ? 'Validation failed'
        : typeof rawMessage === 'string'
          ? rawMessage
          : exception.message;
      const code =
        typeof record['code'] === 'string'
          ? record['code']
          : details
            ? 'validation_failed'
            : (DEFAULT_CODES[statusCode] ?? 'error');

      // Pass through extra, explicitly provided fields (e.g. health checks,
      // the current version on a 409) without leaking Nest's internals.
      const extras: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(record)) {
        if (!['statusCode', 'message', 'error', 'code'].includes(key)) {
          extras[key] = value;
        }
      }
      return {
        ...extras,
        statusCode,
        code,
        message,
        ...(details && { details }),
      };
    }

    // body-parser and friends throw plain errors carrying a status.
    const status = (exception as { status?: unknown; statusCode?: unknown })
      ?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return {
        statusCode: status,
        code: DEFAULT_CODES[status] ?? 'bad_request',
        message:
          status === 413 ? 'Request body is too large' : 'Malformed request',
      };
    }

    const error = exception instanceof Error ? exception : undefined;
    this.logger.error(
      `${request.method} ${routeOf(request)} failed: ${error?.message ?? 'unknown error'}`,
      error?.stack,
    );
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'internal_error',
      message: 'Something went wrong on our side',
    };
  }
}
