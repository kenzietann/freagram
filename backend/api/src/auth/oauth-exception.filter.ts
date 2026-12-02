import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import type { OAuthErrorCode } from '@freagram/shared';
import type { Response } from 'express';
import { AppConfig } from '../config/app-config';
import { safeReturnTo } from './cookies';
import { OAuthFlowError, type OAuthRequest } from './oauth.types';

/**
 * The OAuth routes are browser navigations, so failures must end in a
 * redirect back to the app (with a stable `?error=` code), never in a JSON
 * error page.
 */
@Catch()
@Injectable()
export class OAuthExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('OAuth');

  constructor(private readonly config: AppConfig) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<OAuthRequest>();
    const response = http.getResponse<Response>();

    // "Connect a provider" needs a session: send signed-out visitors to the
    // sign-in page and bring them back afterwards.
    if (exception instanceof UnauthorizedException) {
      response.redirect(
        302,
        `${this.config.appUrl}/login?returnTo=${encodeURIComponent('/settings/accounts')}`,
      );
      return;
    }

    let code: OAuthErrorCode = 'provider_error';
    let mode = request.oauthState?.mode ?? 'login';
    if (exception instanceof OAuthFlowError) {
      code = exception.code;
      mode = exception.mode;
    } else if (
      exception instanceof HttpException &&
      exception.getStatus() === HttpStatus.TOO_MANY_REQUESTS
    ) {
      code = 'rate_limited';
    } else {
      // Unexpected: log the message only — never tokens, codes or profiles.
      const message =
        exception instanceof Error ? exception.message : String(exception);
      this.logger.error(`OAuth flow failed unexpectedly: ${message}`);
    }

    // A first sign-in that skipped the privacy box goes to where the box is.
    const target =
      mode === 'link'
        ? '/settings/accounts'
        : code === 'privacy_required'
          ? '/signup'
          : '/login';
    // The sign-up page keeps where the person was heading (a shared diagram).
    const returnTo =
      code === 'privacy_required'
        ? safeReturnTo(request.oauthState?.returnTo)
        : '/';
    const carry =
      returnTo === '/' ? '' : `&returnTo=${encodeURIComponent(returnTo)}`;
    response.redirect(
      302,
      `${this.config.appUrl}${target}?error=${code}${carry}`,
    );
  }
}
