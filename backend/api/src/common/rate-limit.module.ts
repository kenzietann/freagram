import { type ExecutionContext, Injectable, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import {
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  ThrottlerModule,
} from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AppConfig } from '../config/app-config';

const ONE_MINUTE_MS = 60_000;

/**
 * The path the way the router matches it: Express ignores letter case and a
 * trailing slash, so `/api/AUTH/…` and `/api/v1/validate/` reach the same
 * handlers and must count against the same limits.
 */
export function routedPath(path: string): string {
  const lower = path.toLowerCase();
  return lower.length > 1 ? lower.replace(/\/+$/, '') : lower;
}

function pathOf(context: ExecutionContext): string | null {
  if (context.getType() !== 'http') return null;
  return routedPath(context.switchToHttp().getRequest<Request>().path);
}

function isAuthRoute(context: ExecutionContext): boolean {
  const path = pathOf(context);
  // Registering an OAuth app is open to anyone, so it is held as tightly.
  return (
    path !== null &&
    (path.startsWith('/api/auth/') || path === '/api/oauth/register')
  );
}

/** Everything that makes the renderer work: validate, render, …/render. */
function isRenderRoute(context: ExecutionContext): boolean {
  const path = pathOf(context);
  return (
    path !== null &&
    (path === '/api/v1/validate' ||
      path === '/api/v1/render' ||
      /^\/api\/v1\/diagrams\/[^/]+\/render$/.test(path) ||
      /^\/api\/v1\/shared\/[^/]+\/image\.(svg|png)$/.test(path))
  );
}

/**
 * Says when to come back in the header every client knows. (The library
 * names it after the limit that was hit — `Retry-After-auth` — which no
 * HTTP client or agent looks for.)
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    if (context.getType() === 'http') {
      const response = context.switchToHttp().getResponse<Response>();
      const seconds = Math.max(
        1,
        Math.ceil(detail.timeToBlockExpire || detail.timeToExpire),
      );
      if (!response.headersSent) {
        response.setHeader('Retry-After', String(seconds));
      }
    }
    return super.throwThrottlingException(context, detail);
  }
}

/**
 * Anti-abuse rate limits (the only kind of limit Freagram has).
 *
 *  - `default`: every request, per client.
 *  - `auth`: a much tighter budget for the sign-in / token endpoints.
 *  - `render`: validating and drawing diagrams, which costs real CPU.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        throttlers: [
          {
            name: 'default',
            ttl: ONE_MINUTE_MS,
            limit: config.rateLimit.perMinute,
          },
          {
            name: 'auth',
            ttl: ONE_MINUTE_MS,
            limit: config.rateLimit.authPerMinute,
            skipIf: (context) => !isAuthRoute(context),
          },
          {
            name: 'render',
            ttl: ONE_MINUTE_MS,
            limit: config.rateLimit.renderPerMinute,
            skipIf: (context) => !isRenderRoute(context),
            // One budget for all drawing, not one per endpoint.
            generateKey: (_context, tracker, throttler) =>
              `${throttler}:${tracker}`,
          },
        ],
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class RateLimitModule {}
