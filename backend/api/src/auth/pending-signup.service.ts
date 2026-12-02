import { BadRequestException, Injectable } from '@nestjs/common';
import type { PasswordSignUpDto } from '@freagram/shared';
import { randomToken, sha256Hex } from '../common/crypto';
import { AppConfig } from '../config/app-config';
import {
  type User,
  normalizeEmail,
  normalizeUsername,
} from '../database/entities';
import { confirmSignupEmail } from '../email/email-templates';
import { EmailService } from '../email/email.service';
import { RedisService } from '../redis/redis.service';
import { AuthService } from './auth.service';
import { hashPassword } from './passwords';

/** What waits in Redis until the address is confirmed. */
interface PendingSignup {
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  /** When the box was ticked (ISO). Older waiting sign-ups have none. */
  privacyAcceptedAt?: string;
}

const tokenKey = (hash: string) => `signup:token:${hash}`;
const emailKey = (email: string) => `signup:email:${email}`;
const usernameKey = (username: string) => `signup:username:${username}`;

/**
 * Sign-ups wait in Redis, not in the database, until the address is
 * confirmed: a link is mailed to it, and only following that link makes the
 * account. A sign-up nobody confirms expires with its Redis keys
 * (SIGNUP_CONFIRM_HOURS), and nothing of it is left anywhere.
 *
 * Kept per pending sign-up, all expiring together:
 *   signup:token:<sha256 of the link's token>  the details (password hashed)
 *   signup:email:<address>                     that token's hash
 *   signup:username:<name>                     the address that holds the name
 */
@Injectable()
export class PendingSignupService {
  constructor(
    private readonly config: AppConfig,
    private readonly redis: RedisService,
    private readonly email: EmailService,
    private readonly auth: AuthService,
  ) {}

  /** Whether sign-ups wait for a confirmation (only when email can be sent). */
  get enabled(): boolean {
    return this.email.enabled;
  }

  /**
   * Keeps the sign-up and mails the link. Signing up again with the same
   * address replaces the earlier one (and its link).
   */
  async start(body: PasswordSignUpDto): Promise<void> {
    const email = normalizeEmail(body.email);
    const username = normalizeUsername(body.username);
    await this.auth.assertAvailable(email, username);

    const redis = await this.redis.client();
    const ttl = this.config.signupConfirmSeconds;
    // The username is held for whoever asked for it first, until it expires.
    const held = await redis.set(usernameKey(username), email, 'EX', ttl, 'NX');
    if (held !== 'OK' && (await redis.get(usernameKey(username))) !== email) {
      throw this.auth.taken('username');
    }

    // An earlier sign-up with this address gives way: its link stops working,
    // and a username it held (if another) is free again.
    const earlierHash = await redis.get(emailKey(email));
    if (earlierHash) {
      const earlier = await redis.get(tokenKey(earlierHash));
      await redis.del(tokenKey(earlierHash));
      if (earlier) {
        const was = (JSON.parse(earlier) as PendingSignup).username;
        if (was !== username && (await redis.get(usernameKey(was))) === email) {
          await redis.del(usernameKey(was));
        }
      }
    }

    const token = randomToken(32);
    const pending: PendingSignup = {
      name: body.name.trim().slice(0, 200),
      username,
      email,
      passwordHash: await hashPassword(body.password),
      privacyAcceptedAt: new Date().toISOString(),
    };
    await redis
      .multi()
      .set(tokenKey(sha256Hex(token)), JSON.stringify(pending), 'EX', ttl)
      .set(emailKey(email), sha256Hex(token), 'EX', ttl)
      .expire(usernameKey(username), ttl)
      .exec();

    void this.email.send(
      email,
      confirmSignupEmail(
        `${this.config.appUrl}/confirm-signup?token=${token}`,
        Math.max(1, Math.round(ttl / 3600)),
      ),
    );
  }

  /** Makes the account from a confirmation link. Works once. */
  async confirm(token: string): Promise<User> {
    const redis = await this.redis.client();
    const hash = sha256Hex(token);
    // GETDEL: two clicks on one link cannot both make an account.
    const stored = await redis.getdel(tokenKey(hash));
    if (!stored) {
      throw new BadRequestException({
        code: 'link_invalid',
        message:
          'This link has expired or was already used. Sign up again to get a new one.',
      });
    }
    const pending = JSON.parse(stored) as PendingSignup;
    if ((await redis.get(emailKey(pending.email))) === hash) {
      await redis.del(emailKey(pending.email));
    }
    if ((await redis.get(usernameKey(pending.username))) === pending.email) {
      await redis.del(usernameKey(pending.username));
    }
    return this.auth.createPasswordUser(
      pending,
      true,
      // A sign-up kept from before the box existed agreed by confirming now.
      new Date(pending.privacyAcceptedAt ?? Date.now()),
    );
  }

  /** Whether a name or an address belongs to a sign-up still waiting. */
  async isWaiting(identifier: string): Promise<boolean> {
    if (!this.enabled) return false;
    try {
      const redis = await this.redis.client();
      const key = identifier.trim().toLowerCase();
      return (
        (await redis.exists(
          key.includes('@') ? emailKey(key) : usernameKey(key),
        )) === 1
      );
    } catch {
      return false;
    }
  }
}
