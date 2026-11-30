import {
  type ExecutionContext,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import type { AuthenticatedRequest, Principal } from './principal';

export const IS_PUBLIC_KEY = 'freagram:isPublic';

/**
 * Routes require authentication by default. `@Public()` opts a route out;
 * if valid credentials are present anyway, the principal is still attached.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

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

/** The principal if there is one, otherwise undefined (for public routes). */
export const OptionalPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().principal,
);
