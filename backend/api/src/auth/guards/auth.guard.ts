import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CSRF_HEADER_NAME } from '@freagram/shared';
import { ACCESS_COOKIE, CSRF_COOKIE } from '../cookies';
import { CsrfService } from '../csrf.service';
import { IS_PUBLIC_KEY } from '../decorators';
import type { AuthenticatedRequest, Principal } from '../principal';
import { SessionService } from '../session.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Global guard: every route requires a principal unless marked `@Public()`.
 *
 * Cookie-authenticated requests that change state must also carry a valid
 * CSRF token. (API keys, added later, are sent in a header the browser never
 * attaches by itself, so they are exempt.)
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly csrf: CsrfService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const principal = await this.authenticate(request);
    request.principal = principal ?? undefined;

    if (!principal) {
      if (isPublic) return true;
      throw new UnauthorizedException({
        code: 'unauthenticated',
        message: 'Authentication required',
      });
    }

    if (principal.kind === 'user' && !SAFE_METHODS.has(request.method)) {
      const cookies = request.cookies as Record<string, string> | undefined;
      const valid = this.csrf.verify(
        request.get(CSRF_HEADER_NAME),
        cookies?.[CSRF_COOKIE],
        principal.sessionId,
      );
      if (!valid) {
        throw new ForbiddenException({
          code: 'csrf_failed',
          message: 'Missing or invalid CSRF token',
        });
      }
    }
    return true;
  }

  private async authenticate(
    request: AuthenticatedRequest,
  ): Promise<Principal | null> {
    const cookies = request.cookies as Record<string, string> | undefined;
    const accessToken = cookies?.[ACCESS_COOKIE];
    if (!accessToken) return null;
    const session = await this.sessions.verifyAccessToken(accessToken);
    if (!session) return null;
    return {
      kind: 'user',
      userId: session.userId,
      sessionId: session.sessionId,
    };
  }
}
