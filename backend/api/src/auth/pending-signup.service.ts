import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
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

function linkInvalid(): BadRequestException {
  return new BadRequestException({
    code: 'link_invalid',
    message:
      'This link has expired or was already used. Sign up again to get a new one.',
  });
}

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
   * the request is refused with `signup_mail_wait`, so that whoever signs up
   * is told to look for the email already sent or to wait, never left waiting
   * for one that will not come. (That says only that somebody signed up with
   * the address lately, the same with or without an account.) Signing up
   * again does not cancel an earlier link, so nobody can keep a person's link
   * from working.
   */
  async start(body: PasswordSignUpDto): Promise<void> {
    const email = normalizeEmail(body.email);
    const username = normalizeUsername(body.username);
    const taken = await this.auth.whichTaken(email, username);
    if (taken.username) throw this.auth.taken('username');

    const redis = await this.redis.client();
    const ttl = this.config.signupConfirmSeconds;
    // A username held by a sign-up from another address is taken, whether or
    // not this address has an account: the answer must not depend on that.
    const holder = await redis.get(usernameKey(username));
    if (holder && holder !== email) throw this.auth.taken('username');
    // The password is hashed either way, so the time the answer takes does
    // not tell an address with an account from one without.
    const passwordHash = await hashPassword(body.password);

    const wait = await this.mailWait(email);
    if (wait > 0) {
      throw new HttpException(
        {
          code: 'signup_mail_wait',
          message:
            'An email went to this address a short while ago. Look for it, spam included, or try again later.',
          retryAfterSeconds: wait,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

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

    // The username is held for whoever asked for it first, until it expires.
    const held = await redis.set(usernameKey(username), email, 'EX', ttl, 'NX');
    if (held !== 'OK' && (await redis.get(usernameKey(username))) !== email) {
      throw this.auth.taken('username');
    }

    const token = randomToken(32);
    const pending: PendingSignup = {
      name: body.name.trim().slice(0, 200),
      username,
      email,
      passwordHash,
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

  /**
   * How many seconds until another sign-up email may go to the address: 0
   * when one may go now (and it is counted).
   */
  private async mailWait(email: string): Promise<number> {
    const redis = await this.redis.client();
    const first = await redis.set(
      mailedKey(email),
      '1',
      'EX',
      SIGNUP_MAIL_COOLDOWN_SECONDS,
      'NX',
    );
    if (first !== 'OK') {
      return Math.max(1, await redis.ttl(mailedKey(email)));
    }
    const count = await redis.incr(mailCountKey(email));
    if (count === 1) await redis.expire(mailCountKey(email), 3600);
    if (count <= SIGNUP_MAILS_PER_HOUR) return 0;
    return Math.max(1, await redis.ttl(mailCountKey(email)));
  }

  /**
   * Makes the account from a confirmation link and the password chosen with
   * it. Works once. The password is what shows that whoever follows the link
   * also signed up: without it, someone could sign up with another person's
   * address and a password of their own, wait for that person to click the
   * link, and sign in to the account it made. A wrong password leaves the
   * link working (the auth rate limit bounds the guesses).
   */
  async confirm(token: string, password: string): Promise<User> {
    const redis = await this.redis.client();
    const hash = sha256Hex(token);
    const waiting = await redis.get(tokenKey(hash));
    if (!waiting) throw linkInvalid();
    const { passwordHash } = JSON.parse(waiting) as PendingSignup;
    if (!(await verifyPassword(password, passwordHash))) {
      throw new UnauthorizedException({
        code: 'wrong_password',
        message: 'That is not the password chosen when signing up.',
      });
    }
    // GETDEL: two confirmations of one link cannot both make an account.
    const stored = await redis.getdel(tokenKey(hash));
    if (!stored) throw linkInvalid();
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
