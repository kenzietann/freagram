import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  PRIVACY_POLICY_VERSION,
  type PasswordSignUpDto,
} from '@freagram/shared';
import { DataSource, type EntityManager, QueryFailedError } from 'typeorm';
import {
  OAuthAccount,
  User,
  normalizeEmail,
  normalizeUsername,
} from '../database/entities';
import { claimInvitations } from '../sharing/claim-invitations';
import { OAuthFlowError, type OAuthProfile } from './oauth.types';
import { burnPasswordCheck, hashPassword, verifyPassword } from './passwords';

const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code ===
      UNIQUE_VIOLATION
  );
}

@Injectable()
export class AuthService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Resolves a provider profile to a Freagram user, creating the user and/or
   * connecting the provider account as needed.
   *
   * Account matching rules:
   *  1. A provider account we already know signs in as its user.
   *  2. Otherwise the provider must vouch for the email (verified). Unverified
   *     addresses are rejected outright: anyone can type someone else's
   *     address into a provider profile.
   *  3. A verified email that matches an existing user connects this provider
   *     to that user (the same person signing in with a second provider).
   *  4. Otherwise a new user is created.
   */
  async signInWithOAuth(
    profile: OAuthProfile,
    /** Whether the sign-up page's privacy box was ticked before leaving. */
    acceptedPrivacy = false,
  ): Promise<User> {
    try {
      return await this.resolveUser(profile, acceptedPrivacy);
    } catch (error) {
      // Two first-time sign-ins racing for the same email: the loser retries
      // and finds the row the winner just created.
      if (isUniqueViolation(error))
        return this.resolveUser(profile, acceptedPrivacy);
      throw error;
    }
  }

  /**
   * A new account with a username and a password. Its address is not
   * verified: nothing shared with it is claimed until Google or GitHub
   * vouches for it (see resolveUser and linkAccount).
   */
  async signUpWithPassword(body: PasswordSignUpDto): Promise<User> {
    const email = normalizeEmail(body.email);
    const username = normalizeUsername(body.username);
    await this.assertAvailable(email, username);
    return this.createPasswordUser(
      {
        email,
        username,
        name: body.name,
        passwordHash: await hashPassword(body.password),
      },
      false,
      new Date(),
    );
  }

  /** Refuses an address or a username that an account already has. */
  async assertAvailable(email: string, username: string): Promise<void> {
    const taken = await this.dataSource.getRepository(User).findOne({
      where: [{ email }, { username }],
    });
    if (taken) throw this.taken(taken.email === email ? 'email' : 'username');
  }

  /** Which of the two belongs to an account already. */
  async whichTaken(
    email: string,
    username: string,
  ): Promise<{ email: boolean; username: boolean }> {
    const found = await this.dataSource.getRepository(User).find({
      where: [{ email }, { username }],
      select: { id: true, email: true, username: true },
    });
    return {
      email: found.some((user) => user.email === email),
      username: found.some((user) => user.username === username),
    };
  }

  /**
   * Makes the account. `verified` when the address was proved (a confirmed
   * sign-up); then what was shared with it arrives too.
   */
  async createPasswordUser(
    account: {
      email: string;
      username: string;
      name: string;
      passwordHash: string;
    },
    verified: boolean,
    /** When the person agreed to the privacy policy. */
    privacyAcceptedAt: Date,
  ): Promise<User> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const users = manager.getRepository(User);
        const user = await users.save(
          users.create({
            email: account.email,
            username: account.username,
            name: account.name.trim().slice(0, 200),
            passwordHash: account.passwordHash,
            emailVerified: verified,
            avatarUrl: null,
            privacyAcceptedAt,
            privacyVersion: PRIVACY_POLICY_VERSION,
          }),
        );
        if (verified) await claimInvitations(manager, user.id, [user.email]);
        return user;
      });
    } catch (error) {
      // Two sign-ups racing for the same name or address.
      if (isUniqueViolation(error)) {
        const again = await this.dataSource
          .getRepository(User)
          .findOne({ where: { email: account.email } });
        throw this.taken(again ? 'email' : 'username');
      }
      throw error;
    }
  }

  /** The username or the address, and the password. Same answer for every miss. */
  async signInWithPassword(
    identifier: string,
    password: string,
  ): Promise<User> {
    const key = identifier.trim().toLowerCase();
    const user = await this.dataSource.getRepository(User).findOne({
      where: key.includes('@') ? { email: key } : { username: key },
    });
    if (!user?.passwordHash) {
      await burnPasswordCheck(password);
      throw this.wrongCredentials();
    }
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw this.wrongCredentials();
    }
    return user;
  }

  private wrongCredentials(): UnauthorizedException {
    return new UnauthorizedException({
      code: 'invalid_credentials',
      message: 'That username or email and password do not match.',
    });
  }

  taken(what: 'email' | 'username'): ConflictException {
    return what === 'email'
      ? new ConflictException({
          code: 'email_taken',
          message:
            'There is already an account with this email. Sign in instead.',
        })
      : new ConflictException({
          code: 'username_taken',
          message: 'This username is taken. Try another one.',
        });
  }

  /**
   * A provider has just vouched for the address of an account that signed
   * up with a password and never proved it. Whoever owns the address owns the
   * account: the password, every session and every API key are cancelled, so
   * that somebody who signed up under another person's address keeps nothing.
   */
  private async takeOver(manager: EntityManager, user: User): Promise<void> {
    user.emailVerified = true;
    if (user.passwordHash) {
      user.passwordHash = null;
      await manager.query(
        `UPDATE refresh_tokens SET revoked_at = now()
          WHERE user_id = $1 AND revoked_at IS NULL`,
        [user.id],
      );
      await manager.query(
        `UPDATE api_keys SET revoked_at = now()
          WHERE user_id = $1 AND revoked_at IS NULL`,
        [user.id],
      );
    }
    await manager.getRepository(User).save(user);
  }

  /** Connects an additional provider to an already signed-in user. */
  async linkAccount(userId: string, profile: OAuthProfile): Promise<void> {
    this.assertUsable(profile, 'link');
    const accounts = this.dataSource.getRepository(OAuthAccount);

    const existing = await accounts.findOne({
      where: {
        provider: profile.provider,
        providerUserId: profile.providerUserId,
      },
    });
    if (existing) {
      if (existing.userId === userId) return; // already connected: no-op
      throw new OAuthFlowError('account_in_use', 'link');
    }

    const sameProvider = await accounts.findOne({
      where: { userId, provider: profile.provider },
    });
    if (sameProvider) {
      throw new OAuthFlowError('provider_already_connected', 'link');
    }

    try {
      await accounts.insert({
        userId,
        provider: profile.provider,
        providerUserId: profile.providerUserId,
        email: profile.email ? normalizeEmail(profile.email) : null,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new OAuthFlowError('account_in_use', 'link');
      }
      throw error;
    }
    // assertUsable() has established that the provider verified this address.
    const user = await this.dataSource
      .getRepository(User)
      .findOne({ where: { id: userId } });
    if (
      user &&
      !user.emailVerified &&
      user.email === normalizeEmail(profile.email as string)
    ) {
      // Signed in with the password, so the same person: keep it.
      user.emailVerified = true;
      await this.dataSource.getRepository(User).save(user);
    }
    await claimInvitations(this.dataSource.manager, userId, [
      profile.email,
      user?.emailVerified ? user.email : null,
    ]);
  }

  private assertUsable(profile: OAuthProfile, mode: 'login' | 'link'): void {
    if (!profile.providerUserId) {
      throw new OAuthFlowError('provider_error', mode);
    }
    if (!profile.email || !profile.emailVerified) {
      throw new OAuthFlowError('email_unverified', mode);
    }
  }

  private resolveUser(
    profile: OAuthProfile,
    acceptedPrivacy: boolean,
  ): Promise<User> {
    return this.dataSource.transaction(async (manager) => {
      const accounts = manager.getRepository(OAuthAccount);
      const users = manager.getRepository(User);

      const known = await accounts.findOne({
        where: {
          provider: profile.provider,
          providerUserId: profile.providerUserId,
        },
        relations: { user: true },
      });
      if (known?.user) {
        if (!known.user.avatarUrl && profile.avatarUrl) {
          known.user.avatarUrl = profile.avatarUrl;
          await users.save(known.user);
        }
        await claimInvitations(manager, known.user.id, [
          known.user.emailVerified ? known.user.email : null,
          known.email,
        ]);
        return known.user;
      }

      this.assertUsable(profile, 'login');
      const email = normalizeEmail(profile.email as string);

      let user = await users.findOne({ where: { email } });
      if (!user) {
        // A new account only with the privacy policy agreed to: the sign-in
        // page sends first-timers to the sign-up page's box.
        if (!acceptedPrivacy) throw new OAuthFlowError('privacy_required');
        user = await users.save(
          users.create({
            email,
            name: (profile.name ?? email.split('@')[0]).slice(0, 200),
            avatarUrl: profile.avatarUrl,
            privacyAcceptedAt: new Date(),
            privacyVersion: PRIVACY_POLICY_VERSION,
          }),
        );
      } else {
        if (!user.emailVerified) await this.takeOver(manager, user);
        if (!user.avatarUrl && profile.avatarUrl) {
          user.avatarUrl = profile.avatarUrl;
          await users.save(user);
        }
      }

      await accounts.insert({
        userId: user.id,
        provider: profile.provider,
        providerUserId: profile.providerUserId,
        email,
      });
      // Diagrams shared with this address before the person had an account
      // (or before they connected this provider) become theirs to open now.
      await claimInvitations(manager, user.id, [user.email, email]);
      return user;
    });
  }
}
