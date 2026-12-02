import { BadRequestException, Injectable } from '@nestjs/common';
import type { PasswordSignUpDto } from '@freagram/shared';
import { randomToken, sha256Hex } from '../common/crypto';
import { AppConfig } from '../config/app-config';
import {
  type User,
  normalizeEmail,
  normalizeUsername,
} from '../database/entities';
import {
  accountExistsEmail,
  confirmSignupEmail,
} from '../email/email-templates';
import { EmailService } from '../email/email.service';
import { RedisService } from '../redis/redis.service';
import { AuthService } from './auth.service';
import { hashPassword, verifyPassword } from './passwords';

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
const mailedKey = (email: string) => `signup:mailed:${email}`;
const mailCountKey = (email: string) => `signup:mails:${email}`;

/** At most one sign-up email to an address in this many seconds… */
export const SIGNUP_MAIL_COOLDOWN_SECONDS = 60;
/** …and at most this many in an hour, whoever asks. */
export const SIGNUP_MAILS_PER_HOUR = 5;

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
 *
 * and, to keep sign-up from being used to flood an inbox:
 *   signup:mailed:<address>                    set for a minute after a mail
 *   signup:mails:<address>                     mails this hour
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
   * Keeps the sign-up and mails the link. The answer is the same whether or
   * not the address has an account, so that sign-up cannot tell who uses
   * Freagram: an address that has one is mailed a note saying so instead.
   *
   * An address gets one email a minute and five an hour at most; past that
   * the request is quietly dropped. Signing up again does not cancel an
   * earlier link, so nobody can keep a person's link from working.
   */
  async start(body: PasswordSignUpDto): Promise<void> {
    const email = normalizeEmail(body.email);
    const username = normalizeUsername(body.username);
    const taken = await this.auth.whichTaken(email, username);
    if (taken.username) throw this.auth.taken('username');

    const redis = await this.redis.client();
    const ttl = this.config.signupConfirmSeconds;
    // The username is held for whoever asked for it first, until it expires.
    if (!taken.email) {
      const held = await redis.set(
        usernameKey(username),
        email,
        'EX',
        ttl,
        'NX',
      );
      if (held !== 'OK' && (await redis.get(usernameKey(username))) !== email) {
        throw this.auth.taken('username');
      }
    }

    if (!(await this.mayMail(email))) return;

    if (taken.email) {
      void this.email.send(
        email,
        accountExistsEmail(
          `${this.config.appUrl}/login`,
          `${this.config.appUrl}/forgot-password`,
        ),
      );
      return;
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

  /** Whether another sign-up email may go to the address now. */
  private async mayMail(email: string): Promise<boolean> {
    const redis = await this.redis.client();
    const first = await redis.set(
      mailedKey(email),
      '1',
      'EX',
      SIGNUP_MAIL_COOLDOWN_SECONDS,
      'NX',
    );
    if (first !== 'OK') return false;
    const count = await redis.incr(mailCountKey(email));
    if (count === 1) await redis.expire(mailCountKey(email), 3600);
    return count <= SIGNUP_MAILS_PER_HOUR;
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

  /**
   * Whether the name or address and the password are those of a sign-up
   * still waiting for its link. Only the person who signed up can learn
   * that it waits; anyone else gets the usual wrong-password answer.
   */
  async isWaitingFor(identifier: string, password: string): Promise<boolean> {
    if (!this.enabled) return false;
    try {
      const redis = await this.redis.client();
      const byEmail = identifier.includes('@');
      const key = byEmail
        ? normalizeEmail(identifier)
        : normalizeUsername(identifier);
      const email = byEmail ? key : await redis.get(usernameKey(key));
      if (!email) return false;
      const hash = await redis.get(emailKey(email));
      const stored = hash ? await redis.get(tokenKey(hash)) : null;
      if (!stored) return false;
      const pending = JSON.parse(stored) as PendingSignup;
      if (!byEmail && pending.username !== key) return false;
      return await verifyPassword(password, pending.passwordHash);
    } catch {
      return false;
    }
  }
}
