import { timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { RENDERER_TOKEN_HEADER } from '@freagram/shared';
import type { Request } from 'express';
import { RendererConfig } from '../config/renderer-config';

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Only the API may ask for renders. Being on a private network is the first
 * line of defence; this shared secret is the second, for the day the network
 * turns out to be less private than intended.
 */
@Injectable()
export class RendererTokenGuard implements CanActivate {
  constructor(private readonly config: RendererConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.token;
    // No token configured: local development on loopback.
    if (!expected) return true;
    const presented = context
      .switchToHttp()
      .getRequest<Request>()
      .get(RENDERER_TOKEN_HEADER);
    if (!presented || !sameSecret(presented, expected)) {
      throw new UnauthorizedException({
        code: 'invalid_renderer_token',
        message: 'Missing or invalid renderer token',
      });
    }
    return true;
  }
}
