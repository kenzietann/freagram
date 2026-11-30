import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import {
  deriveKey,
  hmacSha256,
  randomToken,
  safeEqual,
} from '../common/crypto';
import { AppConfig } from '../config/app-config';
import type { OAuthAppState } from './oauth.types';

export const OAUTH_STATE_COOKIE = 'fg_oauth_state';
const STATE_TTL_MS = 10 * 60 * 1000;
const COOKIE_PATH = '/api/auth';

interface StoredState {
  /** Random handle sent to the provider as the `state` parameter. */
  h: string;
  /** Application state to restore after the redirect. */
  s: OAuthAppState;
  /** Expiry (epoch milliseconds). */
  e: number;
}

type StoreCallback = (error: Error | null, handle?: string) => void;
type VerifyCallback = (
  error: Error | null,
  ok: boolean,
  state?: OAuthAppState | { message: string },
) => void;

/**
 * Cookie-backed OAuth `state` storage for passport-oauth2.
 *
 * Passport's default store needs a server-side session; Freagram has none.
 * Instead the state lives in a short-lived, signed, httpOnly cookie that is
 * bound to the browser which started the flow. On the way back the `state`
 * query parameter must match the cookie, which defeats login CSRF.
 *
 * passport-oauth2 picks the calling convention from `Function.length`, so the
 * parameter counts of `store` (4) and `verify` (3) are part of the contract.
 */
@Injectable()
export class OAuthStateStore {
  private readonly key: string;

  constructor(private readonly config: AppConfig) {
    this.key = deriveKey(config.auth.jwtSecret, 'oauth-state');
  }

  store(
    request: Request,
    state: OAuthAppState | undefined,
    _meta: unknown,
    callback: StoreCallback,
  ): void {
    const handle = randomToken(24);
    const stored: StoredState = {
      h: handle,
      s: state ?? { mode: 'login', returnTo: '/' },
      e: Date.now() + STATE_TTL_MS,
    };
    request.res?.cookie(OAUTH_STATE_COOKIE, this.encode(stored), {
      httpOnly: true,
      secure: this.config.auth.cookieSecure,
      sameSite: 'lax',
      path: COOKIE_PATH,
      maxAge: STATE_TTL_MS,
    });
    callback(null, handle);
  }

  verify(request: Request, providedState: string, callback: VerifyCallback) {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const raw = cookies?.[OAUTH_STATE_COOKIE];
    // Single use, whatever the outcome.
    request.res?.clearCookie(OAUTH_STATE_COOKIE, {
      httpOnly: true,
      secure: this.config.auth.cookieSecure,
      sameSite: 'lax',
      path: COOKIE_PATH,
    });

    const stored = typeof raw === 'string' ? this.decode(raw) : null;
    if (
      !stored ||
      stored.e < Date.now() ||
      typeof providedState !== 'string' ||
      !safeEqual(stored.h, providedState)
    ) {
      callback(null, false, {
        message: 'Invalid authorization request state.',
      });
      return;
    }
    callback(null, true, stored.s);
  }

  private encode(stored: StoredState): string {
    const payload = Buffer.from(JSON.stringify(stored)).toString('base64url');
    return `${payload}.${hmacSha256(this.key, payload)}`;
  }

  private decode(value: string): StoredState | null {
    const separator = value.lastIndexOf('.');
    if (separator <= 0) return null;
    const payload = value.slice(0, separator);
    const signature = value.slice(separator + 1);
    if (!safeEqual(signature, hmacSha256(this.key, payload))) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(payload, 'base64url').toString('utf8'),
      ) as StoredState;
      if (
        typeof parsed.h !== 'string' ||
        typeof parsed.e !== 'number' ||
        typeof parsed.s !== 'object' ||
        parsed.s === null
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }
}
