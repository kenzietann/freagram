import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerStorage,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import {
  type ApiScope,
  CSRF_HEADER_NAME,
  OAUTH_ACCESS_TOKEN_PATTERN,
  OAUTH_DEFAULT_SCOPES,
  OAUTH_PROTECTED_RESOURCE_METADATA_PATH,
} from '@freagram/shared';
import type { Response } from 'express';
import { OAuthService } from '../../oauth/oauth.service';
import { AppConfig } from '../../config/app-config';
import { ApiKeysService } from '../api-keys.service';
import { ACCESS_COOKIE, CSRF_COOKIE } from '../cookies';
import { CsrfService } from '../csrf.service';
import {
  IS_PUBLIC_KEY,
  NO_AUTH_KEY,
  OAUTH_RESOURCE_KEY,
  REQUIRED_SCOPE_KEY,
  SESSION_ONLY_KEY,
} from '../decorators';
import type { AuthenticatedRequest, Principal } from '../principal';
import { SessionService } from '../session.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const ONE_MINUTE_MS = 60_000;

/** The token of an `Authorization: Bearer …` header, or null without one. */
function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer[ ]+(\S+)[ ]*$/i.exec(header);
  // "Bearer" with nothing usable after it is a broken credential, not an
  // absent one: it must fail rather than fall back to cookies.
  return match ? match[1] : /^Bearer\b/i.test(header) ? '' : null;
}

/**
 * Global guard: every route requires a principal unless marked `@Public()`.
 *
 * There are two ways to authenticate:
 *
 *  - the web app's session cookies. Requests that change state must then
 *    also carry a valid CSRF token;
 *  - an API key in `Authorization: Bearer <key>`. Browsers never attach that
 *    header by themselves, so no CSRF token is needed — but the key's scopes
 *    limit what it may do, and some routes refuse keys altogether.
 *
 * A request that presents a key is judged by the key alone: a bad key is an
 * error even if valid cookies came along.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly csrf: CsrfService,
    private readonly apiKeys: ApiKeysService,
    private readonly oauth: OAuthService,
    private readonly config: AppConfig,
    @InjectThrottlerStorage() private readonly throttling: ThrottlerStorage,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(NO_AUTH_KEY, targets)) {
      return true;
    }
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_KEY,
      targets,
    );
    const isOAuthResource =
      this.reflector.getAllAndOverride<boolean>(OAUTH_RESOURCE_KEY, targets) ??
      false;

    let principal: Principal | null;
    try {
      principal = await this.authenticate(request, isOAuthResource);
    } catch (error) {
      if (isOAuthResource && error instanceof UnauthorizedException) {
        this.challenge(http.getResponse<Response>(), 'invalid_token');
      }
      throw error;
    }
    request.principal = principal ?? undefined;

    if (!principal) {
      if (isPublic) return true;
      if (isOAuthResource) this.challenge(http.getResponse<Response>());
      throw new UnauthorizedException({
        code: 'unauthenticated',
        message: 'Authentication required',
      });
    }

    await this.limit(principal, http.getResponse<Response>());

    if (principal.kind === 'user') {
      if (!SAFE_METHODS.has(request.method)) {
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

    // --- API key ---------------------------------------------------------------
    if (this.reflector.getAllAndOverride<boolean>(SESSION_ONLY_KEY, targets)) {
      throw new ForbiddenException({
        code: 'session_required',
        message:
          'This action is only available when signed in to the web app, not with an API key',
      });
    }
    // What a public route shows needs no permission at all.
    if (isPublic) return true;

    const declared = this.reflector.getAllAndOverride<
      ApiScope | null | undefined
    >(REQUIRED_SCOPE_KEY, targets);
    const needed: ApiScope | null =
      declared !== undefined
        ? declared
        : SAFE_METHODS.has(request.method)
          ? 'diagrams:read'
          : 'diagrams:write';
    if (needed && !principal.scopes.includes(needed)) {
      throw new ForbiddenException({
        code: 'insufficient_scope',
        message: `This API key does not have the "${needed}" scope`,
        requiredScope: needed,
      });
    }
    return true;
  }

  /**
   * Tells an app how to get a token for the MCP server (RFC 6750, RFC 9728):
   * where the resource's metadata is, and the scopes to ask for.
   */
  private challenge(response: Response, error?: 'invalid_token'): void {
    const metadata = `${this.config.oauthServer.issuer}${OAUTH_PROTECTED_RESOURCE_METADATA_PATH}${new URL(this.config.oauthServer.resource).pathname}`;
    const parts = [
      ...(error ? [`error="${error}"`] : []),
      `resource_metadata="${metadata}"`,
      `scope="${OAUTH_DEFAULT_SCOPES.join(' ')}"`,
    ];
    response.setHeader('WWW-Authenticate', `Bearer ${parts.join(', ')}`);
  }

  private async authenticate(
    request: AuthenticatedRequest,
    isOAuthResource: boolean,
  ): Promise<Principal | null> {
    const presented = bearerToken(request.get('authorization'));
    if (presented !== null && OAUTH_ACCESS_TOKEN_PATTERN.test(presented)) {
      // Issued for the MCP server, so good for nothing else (RFC 8707).
      const principal = isOAuthResource
        ? await this.oauth.authenticate(presented)
        : null;
      if (!principal) {
        throw new UnauthorizedException({
          code: 'invalid_token',
          message: isOAuthResource
            ? 'The access token is invalid, expired or revoked'
            : 'This access token is for the MCP server only; use an API key here',
        });
      }
      return principal;
    }
    if (presented !== null) {
      const principal = await this.apiKeys.authenticate(presented);
      if (!principal) {
        throw new UnauthorizedException({
          code: 'invalid_api_key',
          message: 'The API key is invalid or has been revoked',
        });
      }
      return principal;
    }

    const cookies = request.cookies as Record<string, string> | undefined;
    const accessToken = cookies?.[ACCESS_COOKIE];
    if (!accessToken) return null;
    const session = await this.sessions.verifyAccessToken(accessToken);
    if (!session) return null;
    // An ended session (signed out, password reset) stops working at once.
    if (!(await this.sessions.isActiveRecently(session.sessionId))) return null;
    return {
      kind: 'user',
      userId: session.userId,
      sessionId: session.sessionId,
    };
  }

  /**
   * The per-client budget, counted per person and per API key. (The limit
   * per IP address is applied before authentication, by the throttler
   * guard.) A key that leaks cannot be hammered from many addresses, and one
   * busy script does not use up its owner's own budget in the web app.
   */
  private async limit(principal: Principal, response: Response): Promise<void> {
    const limit = this.config.rateLimit.perMinute;
    const tracker =
      principal.kind === 'apiKey'
        ? `key:${principal.apiKeyId}`
        : `user:${principal.userId}`;
    const usage = await this.throttling.increment(
      tracker,
      ONE_MINUTE_MS,
      limit,
      0,
      'principal',
    );
    if (usage.totalHits <= limit) return;

    response.setHeader(
      'Retry-After',
      String(Math.max(1, Math.ceil(usage.timeToExpire))),
    );
    throw new HttpException(
      {
        code: 'rate_limited',
        message: 'Too many requests. Wait a moment and try again.',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
