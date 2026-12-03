import { CSRF_COOKIE_NAME } from '@freagram/shared';
import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../config/app-config';

export const ACCESS_COOKIE = 'fg_access';
export const REFRESH_COOKIE = 'fg_refresh';
export const CSRF_COOKIE = CSRF_COOKIE_NAME;

/** The refresh token is only ever sent to the auth endpoints. */
export const REFRESH_COOKIE_PATH = '/api/auth';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

function baseOptions(config: AppConfig): CookieOptions {
  return {
    httpOnly: true,
    secure: config.auth.cookieSecure,
    sameSite: 'lax',
    path: '/',
  };
}

export function setSessionCookies(
  response: Response,
  tokens: SessionTokens,
  config: AppConfig,
): void {
  const base = baseOptions(config);
  response.cookie(ACCESS_COOKIE, tokens.accessToken, {
    ...base,
    maxAge: config.auth.accessTokenTtlSeconds * 1000,
  });
  response.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...base,
    path: REFRESH_COOKIE_PATH,
    maxAge: config.auth.refreshTokenTtlSeconds * 1000,
  });
  // Readable by the web app on purpose: it echoes the value in a header.
  response.cookie(CSRF_COOKIE, tokens.csrfToken, {
    ...base,
    httpOnly: false,
    maxAge: config.auth.refreshTokenTtlSeconds * 1000,
  });
}

export function clearSessionCookies(
  response: Response,
  config: AppConfig,
): void {
  const base = baseOptions(config);
  response.clearCookie(ACCESS_COOKIE, base);
  response.clearCookie(REFRESH_COOKIE, { ...base, path: REFRESH_COOKIE_PATH });
  response.clearCookie(CSRF_COOKIE, { ...base, httpOnly: false });
}

/**
 * Only same-site relative paths may be used as a post-login destination;
 * anything else (absolute URLs, protocol-relative URLs, backslash tricks)
 * falls back to the home page. Prevents open redirects.
 */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) {
    return '/';
  }
  if (!value.startsWith('/') || value.startsWith('//')) return '/';
  if (value.includes('\\') || hasControlCharacter(value)) return '/';
  return value;
}

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    if (value.charCodeAt(index) < 0x20) return true;
  }
  return false;
}
