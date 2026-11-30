import { type ExecutionContext, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { AppConfig } from '../config/app-config';

const ONE_MINUTE_MS = 60_000;

function isAuthRoute(context: ExecutionContext): boolean {
  if (context.getType() !== 'http') return false;
  return context
    .switchToHttp()
    .getRequest<Request>()
    .path.startsWith('/api/auth/');
}

/**
 * Anti-abuse rate limits (the only kind of limit Freagram has).
 *
 *  - `default`: every request, per client.
 *  - `auth`: a much tighter budget for the sign-in / token endpoints.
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
        ],
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule {}
