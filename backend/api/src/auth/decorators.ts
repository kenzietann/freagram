import {
  type ExecutionContext,
  ForbiddenException,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import type { ApiScope } from '@freagram/shared';
import type {
  AuthenticatedRequest,
  Principal,
  UserPrincipal,
} from './principal';

export const IS_PUBLIC_KEY = 'freagram:isPublic';
export const SESSION_ONLY_KEY = 'freagram:sessionOnly';
export const REQUIRED_SCOPE_KEY = 'freagram:requiredScope';

/**
 * Routes require authentication by default. `@Public()` opts a route out;
 * if valid credentials are present anyway, the principal is still attached.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * For people signed in to the web app only: API keys are refused. Use it for
 * anything that manages the account itself or its credentials.
 */
export const SessionOnly = () => SetMetadata(SESSION_ONLY_KEY, true);

/**
 * The scope an API key needs for this route. Without it the method decides:
 * reading (GET, HEAD) needs `diagrams:read`, everything else
 * `diagrams:write`. `null` means any valid key will do.
 *
 * Scopes restrict API keys only; a signed-in person can do whatever their
 * role on a diagram allows.
 */
export const RequireScope = (scope: ApiScope | null) =>
  SetMetadata(REQUIRED_SCOPE_KEY, scope);

/** The authenticated principal. Throws 401 if the route is public and nobody is signed in. */
export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.principal) {
      throw new UnauthorizedException({
        code: 'unauthenticated',
        message: 'Authentication required',
      });
    }
    return request.principal;
  },
);

/**
 * The signed-in person, for `@SessionOnly()` routes that need the session
 * itself (the guard has already turned API keys away; this narrows the type).
 */
export const CurrentSession = createParamDecorator(
  (_data: unknown, context: ExecutionContext): UserPrincipal => {
    const { principal } = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();
    if (!principal) {
      throw new UnauthorizedException({
        code: 'unauthenticated',
        message: 'Authentication required',
      });
    }
    if (principal.kind !== 'user') {
      throw new ForbiddenException({
        code: 'session_required',
        message:
          'This action is only available when signed in to the web app, not with an API key',
      });
    }
    return principal;
  },
);

/** The principal if there is one, otherwise undefined (for public routes). */
export const OptionalPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().principal,
);
