import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, QueryFailedError } from 'typeorm';
import { OAuthAccount, User, normalizeEmail } from '../database/entities';
import { claimInvitations } from '../sharing/claim-invitations';
import { OAuthFlowError, type OAuthProfile } from './oauth.types';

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
  async signInWithOAuth(profile: OAuthProfile): Promise<User> {
    try {
      return await this.resolveUser(profile);
    } catch (error) {
      // Two first-time sign-ins racing for the same email: the loser retries
      // and finds the row the winner just created.
      if (isUniqueViolation(error)) return this.resolveUser(profile);
      throw error;
    }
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
    await claimInvitations(this.dataSource.manager, userId, [profile.email]);
  }

  private assertUsable(profile: OAuthProfile, mode: 'login' | 'link'): void {
    if (!profile.providerUserId) {
      throw new OAuthFlowError('provider_error', mode);
    }
    if (!profile.email || !profile.emailVerified) {
      throw new OAuthFlowError('email_unverified', mode);
    }
  }

  private resolveUser(profile: OAuthProfile): Promise<User> {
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
          known.user.email,
          known.email,
        ]);
        return known.user;
      }

      this.assertUsable(profile, 'login');
      const email = normalizeEmail(profile.email as string);

      let user = await users.findOne({ where: { email } });
      if (!user) {
        user = await users.save(
          users.create({
            email,
            name: (profile.name ?? email.split('@')[0]).slice(0, 200),
            avatarUrl: profile.avatarUrl,
          }),
        );
      } else if (!user.avatarUrl && profile.avatarUrl) {
        user.avatarUrl = profile.avatarUrl;
        await users.save(user);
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
