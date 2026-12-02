import { randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  IsNull,
  LessThan,
  MoreThan,
} from 'typeorm';
import { randomToken, sha256Hex } from '../common/crypto';
import { AppConfig } from '../config/app-config';
import { RefreshToken } from '../database/entities';
import type { SessionTokens } from './cookies';
import { CsrfService } from './csrf.service';

/**
 * A rotated refresh token may be presented again within this window without
 * being treated as theft. Covers two tabs refreshing at the same moment and
 * retries after a lost response.
 */
export const ROTATION_GRACE_MS = 10_000;

export interface IssuedSession extends SessionTokens {
  userId: string;
  sessionId: string;
}

interface AccessTokenPayload {
  sub: string;
  sid: string;
}

type RotationOutcome =
  | { kind: 'ok'; session: IssuedSession }
  | { kind: 'invalid' }
  | { kind: 'csrf' }
  | { kind: 'reuse' };

@Injectable()
export class SessionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly jwt: JwtService,
    private readonly config: AppConfig,
    private readonly csrf: CsrfService,
  ) {}

  /** Starts a new browser session for the user. */
  async create(userId: string): Promise<IssuedSession> {
    const manager = this.dataSource.manager;
    // Opportunistic housekeeping: expired tokens are useless to everyone.
    await manager.delete(RefreshToken, {
      userId,
      expiresAt: LessThan(new Date()),
    });
    return this.issue(manager, userId, randomUUID());
  }

  async verifyAccessToken(
    token: string,
  ): Promise<{ userId: string; sessionId: string } | null> {
    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
      if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') {
        return null;
      }
      return { userId: payload.sub, sessionId: payload.sid };
    } catch {
      return null;
    }
  }

  /**
   * Whether a browser session still exists: not signed out, not revoked, not
   * expired. For connections that outlive an access token (WebSockets).
   */
  async isActive(sessionId: string): Promise<boolean> {
    const live = await this.dataSource.getRepository(RefreshToken).count({
      where: {
        familyId: sessionId,
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
    });
    return live > 0;
  }

  /**
   * `isActive`, remembered for a few seconds: asked on every request, so
   * that ending a session (a password reset, signing out everywhere) takes
   * effect at once rather than when its access token runs out.
   */
  async isActiveRecently(sessionId: string): Promise<boolean> {
    const now = Date.now();
    const known = this.recentlyActive.get(sessionId);
    if (known && known.until > now) return known.active;
    const active = await this.isActive(sessionId);
    if (this.recentlyActive.size > 10_000) this.recentlyActive.clear();
    this.recentlyActive.set(sessionId, { active, until: now + 10_000 });
    return active;
  }

  /** Forgets what `isActiveRecently` remembered (after ending sessions here). */
  forgetRecent(): void {
    this.recentlyActive.clear();
  }

  private readonly recentlyActive = new Map<
    string,
    { active: boolean; until: number }
  >();

  /** Which of these sessions still exist: the same test, for many at once. */
  async activeAmong(sessionIds: readonly string[]): Promise<Set<string>> {
    if (sessionIds.length === 0) return new Set();
    const rows: Array<{ family_id: string }> = await this.dataSource.query(
      `SELECT DISTINCT family_id
         FROM refresh_tokens
        WHERE family_id = ANY($1::uuid[])
          AND revoked_at IS NULL
          AND expires_at > now()`,
      [[...sessionIds]],
    );
    return new Set(rows.map((row) => row.family_id));
  }

  /**
   * Exchanges a refresh token for a new access + refresh pair.
   *
   * - The presented token is retired (single use).
   * - Re-presenting a retired token after the grace window means it was
   *   copied: the whole session is revoked.
   */
  async rotate(
    rawRefreshToken: string,
    csrfHeader: string | undefined,
    csrfCookie: string | undefined,
  ): Promise<IssuedSession> {
    const tokenHash = sha256Hex(rawRefreshToken);

    // Outcomes are returned (not thrown) from inside the transaction so that
    // a family revocation is committed before the request is rejected.
    const outcome = await this.dataSource.transaction(
      async (manager): Promise<RotationOutcome> => {
        const tokens = manager.getRepository(RefreshToken);
        const token = await tokens.findOne({
          where: { tokenHash },
          lock: { mode: 'pessimistic_write' },
        });
        const now = new Date();
        if (
          !token ||
          token.revokedAt ||
          token.expiresAt.getTime() <= now.getTime()
        ) {
          return { kind: 'invalid' };
        }
        if (!this.csrf.verify(csrfHeader, csrfCookie, token.familyId)) {
          return { kind: 'csrf' };
        }
        if (token.rotatedAt) {
          const age = now.getTime() - token.rotatedAt.getTime();
          if (age > ROTATION_GRACE_MS) {
            await tokens.update(
              { familyId: token.familyId, revokedAt: IsNull() },
              { revokedAt: now },
            );
            return { kind: 'reuse' };
          }
        } else {
          await tokens.update({ id: token.id }, { rotatedAt: now });
        }
        // The CSRF token belongs to the session, not to one refresh token:
        // keeping it stable means other tabs (and requests already in
        // flight) are not broken by a refresh. It was verified just above.
        return {
          kind: 'ok',
          session: await this.issue(
            manager,
            token.userId,
            token.familyId,
            csrfCookie,
          ),
        };
      },
    );

    switch (outcome.kind) {
      case 'ok':
        return outcome.session;
      case 'csrf':
        throw new ForbiddenException({
          code: 'csrf_failed',
          message: 'Missing or invalid CSRF token',
        });
      case 'reuse':
        throw new UnauthorizedException({
          code: 'session_revoked',
          message: 'This session was revoked. Please sign in again.',
        });
      default:
        throw new UnauthorizedException({
          code: 'session_expired',
          message: 'Your session has expired. Please sign in again.',
        });
    }
  }

  /** Ends the session the refresh token belongs to (sign out). */
  async revokeByRefreshToken(rawRefreshToken: string): Promise<void> {
    const tokens = this.dataSource.getRepository(RefreshToken);
    const token = await tokens.findOne({
      where: { tokenHash: sha256Hex(rawRefreshToken) },
    });
    if (token) await this.revokeSession(token.familyId);
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.dataSource
      .getRepository(RefreshToken)
      .update(
        { familyId: sessionId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
  }

  async sessionIdForRefreshToken(
    rawRefreshToken: string,
  ): Promise<string | null> {
    const token = await this.dataSource
      .getRepository(RefreshToken)
      .findOne({ where: { tokenHash: sha256Hex(rawRefreshToken) } });
    return token?.familyId ?? null;
  }

  private async issue(
    manager: EntityManager,
    userId: string,
    sessionId: string,
    existingCsrfToken?: string,
  ): Promise<IssuedSession> {
    const refreshToken = randomToken(32);
    await manager.insert(RefreshToken, {
      userId,
      familyId: sessionId,
      tokenHash: sha256Hex(refreshToken),
      expiresAt: new Date(
        Date.now() + this.config.auth.refreshTokenTtlSeconds * 1000,
      ),
      rotatedAt: null,
      revokedAt: null,
    });
    const payload: AccessTokenPayload = { sub: userId, sid: sessionId };
    const accessToken = await this.jwt.signAsync(payload, {
      expiresIn: this.config.auth.accessTokenTtlSeconds,
    });
    return {
      userId,
      sessionId,
      accessToken,
      refreshToken,
      csrfToken: existingCsrfToken ?? this.csrf.issue(sessionId),
    };
  }
}
