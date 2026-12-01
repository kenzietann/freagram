import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthProvidersDto,
  CSRF_HEADER_NAME,
  type OAuthProvider,
} from '@freagram/shared';
import type { Request, Response } from 'express';
import { AppConfig } from '../config/app-config';
import { AuthService } from './auth.service';
import {
  CSRF_COOKIE,
  REFRESH_COOKIE,
  clearSessionCookies,
  safeReturnTo,
  setSessionCookies,
} from './cookies';
import { CsrfService } from './csrf.service';
import { Public, SessionOnly } from './decorators';
import { GithubOAuthGuard, GoogleOAuthGuard } from './guards/oauth.guards';
import { OAuthExceptionFilter } from './oauth-exception.filter';
import { OAuthFlowError, type OAuthRequest } from './oauth.types';
import { PasswordSignInBody, PasswordSignUpBody } from './password.dto';
import { SessionService } from './session.service';
import { ApiExcludeController } from '@nestjs/swagger';

function cookie(request: Request, name: string): string | undefined {
  const value = (request.cookies as Record<string, unknown> | undefined)?.[
    name
  ];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/**
 * Signing in and out is something browsers do, with cookies. API keys have
 * no business here.
 */
@ApiExcludeController()
@SessionOnly()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly config: AppConfig,
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly csrf: CsrfService,
  ) {}

  /** Which sign-in buttons the web app should show. */
  @Public()
  @Get('providers')
  providers(): AuthProvidersDto {
    return { providers: this.config.enabledOAuthProviders };
  }

  // --- Google ---------------------------------------------------------------

  @Public()
  @Get('google')
  @UseFilters(OAuthExceptionFilter)
  @UseGuards(GoogleOAuthGuard)
  googleStart(): void {
    // The guard redirects to Google; this handler never runs.
  }

  @Get('google/link')
  @UseFilters(OAuthExceptionFilter)
  @UseGuards(GoogleOAuthGuard)
  googleLink(): void {
    // The guard redirects to Google; this handler never runs.
  }

  @Public()
  @Get('google/callback')
  @UseFilters(OAuthExceptionFilter)
  @UseGuards(GoogleOAuthGuard)
  googleCallback(@Req() request: OAuthRequest, @Res() response: Response) {
    return this.completeOAuth('google', request, response);
  }

  // --- GitHub ---------------------------------------------------------------

  @Public()
  @Get('github')
  @UseFilters(OAuthExceptionFilter)
  @UseGuards(GithubOAuthGuard)
  githubStart(): void {
    // The guard redirects to GitHub; this handler never runs.
  }

  @Get('github/link')
  @UseFilters(OAuthExceptionFilter)
  @UseGuards(GithubOAuthGuard)
  githubLink(): void {
    // The guard redirects to GitHub; this handler never runs.
  }

  @Public()
  @Get('github/callback')
  @UseFilters(OAuthExceptionFilter)
  @UseGuards(GithubOAuthGuard)
  githubCallback(@Req() request: OAuthRequest, @Res() response: Response) {
    return this.completeOAuth('github', request, response);
  }

  // --- Username or email, and a password ------------------------------------

  /** Creates an account and signs it in. */
  @Public()
  @Post('password/signup')
  @HttpCode(201)
  async passwordSignUp(
    @Body() body: PasswordSignUpBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ ok: true }> {
    const user = await this.auth.signUpWithPassword(body);
    setSessionCookies(
      response,
      await this.sessions.create(user.id),
      this.config,
    );
    return { ok: true };
  }

  @Public()
  @Post('password/signin')
  @HttpCode(200)
  async passwordSignIn(
    @Body() body: PasswordSignInBody,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ ok: true }> {
    const user = await this.auth.signInWithPassword(
      body.identifier,
      body.password,
    );
    setSessionCookies(
      response,
      await this.sessions.create(user.id),
      this.config,
    );
    return { ok: true };
  }

  // --- Session lifecycle ----------------------------------------------------

  /**
   * Rotates the refresh token and issues a fresh access token. Public because
   * the access token has usually expired by the time this is called; the
   * refresh cookie plus the CSRF token authenticate the request.
   */
  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ ok: true }> {
    const refreshToken = cookie(request, REFRESH_COOKIE);
    if (!refreshToken) {
      clearSessionCookies(response, this.config);
      throw new UnauthorizedException({
        code: 'session_expired',
        message: 'Your session has expired. Please sign in again.',
      });
    }
    try {
      const session = await this.sessions.rotate(
        refreshToken,
        request.get(CSRF_HEADER_NAME),
        cookie(request, CSRF_COOKIE),
      );
      setSessionCookies(response, session, this.config);
      return { ok: true };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        clearSessionCookies(response, this.config);
      }
      throw error;
    }
  }

  /** Signs out of this browser session. Always succeeds from the caller's view. */
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = cookie(request, REFRESH_COOKIE);
    if (refreshToken) {
      const sessionId =
        await this.sessions.sessionIdForRefreshToken(refreshToken);
      // Only a request that proves it comes from our own pages may end the
      // session; otherwise another site could sign the user out.
      if (
        sessionId &&
        this.csrf.verify(
          request.get(CSRF_HEADER_NAME),
          cookie(request, CSRF_COOKIE),
          sessionId,
        )
      ) {
        await this.sessions.revokeSession(sessionId);
      }
    }
    clearSessionCookies(response, this.config);
  }

  private async completeOAuth(
    provider: OAuthProvider,
    request: OAuthRequest,
    response: Response,
  ): Promise<void> {
    const profile = request.user;
    const state = request.oauthState ?? { mode: 'login', returnTo: '/' };
    if (!profile || profile.provider !== provider) {
      throw new OAuthFlowError('provider_error', state.mode);
    }

    if (state.mode === 'link') {
      if (!state.userId) throw new OAuthFlowError('state_mismatch', 'link');
      await this.auth.linkAccount(state.userId, profile);
      response.redirect(
        302,
        `${this.config.appUrl}/settings/accounts?connected=${provider}`,
      );
      return;
    }

    const user = await this.auth.signInWithOAuth(profile);
    const session = await this.sessions.create(user.id);
    setSessionCookies(response, session, this.config);
    response.redirect(
      302,
      `${this.config.appUrl}${safeReturnTo(state.returnTo)}`,
    );
  }
}
