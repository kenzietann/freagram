import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  type Type,
} from '@nestjs/common';
import { AuthGuard as PassportGuard } from '@nestjs/passport';
import {
  type OAuthErrorCode,
  type OAuthProvider,
  PRIVACY_ACCEPTED_PARAM,
} from '@freagram/shared';
import { AppConfig } from '../../config/app-config';
import { safeReturnTo } from '../cookies';
import {
  type OAuthAppState,
  OAuthFlowError,
  type OAuthProfile,
  type OAuthRequest,
} from '../oauth.types';

function isLinkRoute(request: OAuthRequest): boolean {
  return request.path.endsWith('/link');
}

function classifyFailure(
  request: OAuthRequest,
  error: unknown,
  info: unknown,
): OAuthErrorCode {
  if (request.query['error'] === 'access_denied') return 'access_denied';
  const message =
    info && typeof info === 'object' && 'message' in info
      ? String((info as { message: unknown }).message)
      : '';
  if (!error && /state/i.test(message)) return 'state_mismatch';
  return 'provider_error';
}

/**
 * passport-oauth2 hands a non-string `state` option to the state store
 * untouched (see OAuthStateStore.store); Passport's typings only describe the
 * legacy string form, hence the cast.
 */
function passportState(state: OAuthAppState): { state: string } {
  return { state: state as unknown as string };
}

/**
 * Builds the guard that drives one provider's OAuth flow through Passport.
 *
 * On the way out it redirects to the provider (remembering where to return
 * to); on the way back it exchanges the code, loads the profile and leaves a
 * normalised {@link OAuthProfile} on `request.user`.
 */
function createOAuthGuard(provider: OAuthProvider): Type<CanActivate> {
  @Injectable()
  class OAuthGuard extends PassportGuard(provider) {
    constructor(private readonly config: AppConfig) {
      super();
    }

    override async canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest<OAuthRequest>();
      const mode = isLinkRoute(request) ? 'link' : 'login';
      if (!this.config.oauth[provider]) {
        throw new OAuthFlowError('provider_disabled', mode);
      }
      return (await super.canActivate(context)) as boolean;
    }

    override getAuthenticateOptions(context: ExecutionContext): {
      state: string;
    } {
      const request = context.switchToHttp().getRequest<OAuthRequest>();
      if (isLinkRoute(request) && request.principal?.kind === 'user') {
        return passportState({
          mode: 'link',
          userId: request.principal.userId,
          returnTo: '/settings/accounts',
        });
      }
      return passportState({
        mode: 'login',
        returnTo: safeReturnTo(request.query['returnTo']),
        ...(request.query[PRIVACY_ACCEPTED_PARAM] === 'accepted'
          ? { privacy: true as const }
          : {}),
      });
    }

    // The signature is dictated by @nestjs/passport's generic handleRequest.
    override handleRequest<TUser = OAuthProfile>(
      error: unknown,
      user: TUser | false,
      info: unknown,
      context: ExecutionContext,
    ): TUser {
      const request = context.switchToHttp().getRequest<OAuthRequest>();
      const state =
        info && typeof info === 'object' && 'state' in info
          ? ((info as { state?: OAuthAppState }).state ?? undefined)
          : undefined;
      if (error || !user) {
        throw new OAuthFlowError(
          classifyFailure(request, error, info),
          state?.mode ?? 'login',
        );
      }
      request.oauthState = state;
      return user;
    }
  }
  return OAuthGuard;
}

export const GoogleOAuthGuard = createOAuthGuard('google');
export const GithubOAuthGuard = createOAuthGuard('github');
