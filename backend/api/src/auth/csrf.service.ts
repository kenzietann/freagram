import { Injectable } from '@nestjs/common';
import {
  deriveKey,
  hmacSha256,
  randomToken,
  safeEqual,
} from '../common/crypto';
import { AppConfig } from '../config/app-config';

/**
 * Signed double-submit CSRF tokens.
 *
 * The token is `<nonce>.<hmac(sessionId, nonce)>`. The browser receives it in
 * a readable cookie and must echo it in the `X-CSRF-Token` header on every
 * state-changing request. Because the signature is bound to the session, a
 * token planted by an attacker (e.g. via a sibling subdomain) is rejected.
 */
@Injectable()
export class CsrfService {
  private readonly key: string;

  constructor(config: AppConfig) {
    this.key = deriveKey(config.auth.jwtSecret, 'csrf');
  }

  issue(sessionId: string): string {
    const nonce = randomToken(16);
    return `${nonce}.${this.sign(sessionId, nonce)}`;
  }

  /**
   * @param headerToken value of the X-CSRF-Token header
   * @param cookieToken value of the CSRF cookie
   * @param sessionId   session the request is authenticated as
   */
  verify(
    headerToken: string | undefined,
    cookieToken: string | undefined,
    sessionId: string,
  ): boolean {
    if (!headerToken || !cookieToken) return false;
    if (!safeEqual(headerToken, cookieToken)) return false;
    const separator = headerToken.indexOf('.');
    if (separator <= 0) return false;
    const nonce = headerToken.slice(0, separator);
    const signature = headerToken.slice(separator + 1);
    return safeEqual(signature, this.sign(sessionId, nonce));
  }

  private sign(sessionId: string, nonce: string): string {
    return hmacSha256(this.key, `${sessionId}:${nonce}`);
  }
}
