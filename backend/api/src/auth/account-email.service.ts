import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull, MoreThan, Not, type Repository } from 'typeorm';
import { randomToken, sha256Hex } from '../common/crypto';
import { AppConfig } from '../config/app-config';
import {
  ApiKey,
  EmailToken,
  type EmailTokenPurpose,
  RefreshToken,
  User,
  normalizeEmail,
} from '../database/entities';
import {
  passwordResetEmail,
  verifyEmail as verifyEmailMessage,
} from '../email/email-templates';
import { EmailService } from '../email/email.service';
import { claimInvitations } from '../sharing/claim-invitations';
import { hashPassword, verifyPassword } from './passwords';
import { SessionService } from './session.service';

const HOUR = 60 * 60 * 1000;
const LIFETIME: Record<EmailTokenPurpose, number> = {
  'reset-password': HOUR,
  'verify-email': 48 * HOUR,
};
/** One email of a kind per account per minute, whoever keeps asking. */
const COOLDOWN = 60 * 1000;

/**
 * Everything done with a link sent by email: choosing a new password when
 * the old one is forgotten, and confirming an address. Also setting and
 * changing a password from Settings.
 */
@Injectable()
export class AccountEmailService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: AppConfig,
    private readonly email: EmailService,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Mails a reset link if an account has this address. Answers the same,
   * and as fast, either way: whether an address has an account is nobody's
   * business. The email goes out after the answer.
   */
  async requestPasswordReset(address: string): Promise<void> {
    const email = normalizeEmail(address);
    const user = await this.dataSource
      .getRepository(User)
      .findOne({ where: { email } });
    if (!user) return;
    const token = await this.issue(user, 'reset-password');
    if (!token) return;
    void this.email.send(
      email,
      passwordResetEmail(`${this.config.appUrl}/reset-password?token=${token}`),
    );
  }

  /**
   * Sets the new password from a reset link. Clicking the link proved the
   * address is theirs, so it now counts as verified. Every session is ended
   * and every API key revoked: whoever knew the old password is shut out.
   */
  async resetPassword(token: string, password: string): Promise<User> {
    const passwordHash = await hashPassword(password);
    return this.dataSource
      .transaction(async (manager) => {
        const used = await this.consume(
          manager.getRepository(EmailToken),
          token,
          'reset-password',
        );
        const users = manager.getRepository(User);
        const user = await users.findOneOrFail({ where: { id: used.userId } });
        user.passwordHash = passwordHash;
        if (user.email === used.email) user.emailVerified = true;
        await users.save(user);
        await manager
          .getRepository(RefreshToken)
          .update(
            { userId: user.id, revokedAt: IsNull() },
            { revokedAt: new Date() },
          );
        // Nor does any API key: whoever took the account keeps nothing.
        await manager
          .getRepository(ApiKey)
          .update(
            { userId: user.id, revokedAt: IsNull() },
            { revokedAt: new Date() },
          );
        // No other reset link for this account works any more.
        await manager
          .getRepository(EmailToken)
          .update(
            { userId: user.id, purpose: 'reset-password', usedAt: IsNull() },
            { usedAt: new Date() },
          );
        if (user.emailVerified) {
          await claimInvitations(manager, user.id, [user.email]);
        }
        return user;
      })
      .finally(() => this.sessions.forgetRecent());
  }

  /** Mails a link to confirm the account's address, unless it is confirmed. */
  async sendVerification(
    userId: string,
  ): Promise<'sent' | 'verified' | 'wait'> {
    const user = await this.dataSource
      .getRepository(User)
      .findOneOrFail({ where: { id: userId } });
    if (user.emailVerified) return 'verified';
    const token = await this.issue(user, 'verify-email');
    if (!token) return 'wait';
    void this.email.send(
      user.email,
      verifyEmailMessage(`${this.config.appUrl}/verify-email?token=${token}`),
    );
    return 'sent';
  }

  /** Confirms the address the link was sent to. */
  async verifyEmail(token: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const used = await this.consume(
        manager.getRepository(EmailToken),
        token,
        'verify-email',
      );
      const users = manager.getRepository(User);
      const user = await users.findOneOrFail({ where: { id: used.userId } });
      // (The address changed since the link was sent: it proves nothing now.)
      if (user.email !== used.email) throw this.badLink();
      if (!user.emailVerified) {
        user.emailVerified = true;
        await users.save(user);
      }
      await claimInvitations(manager, user.id, [user.email]);
    });
  }

  /**
   * Sets a password, or changes it. Changing one needs the current password;
   * somebody who signed up with Google or GitHub sets a first one without.
   * Every other session is ended, and changing one revokes every API key.
   */
  async setPassword(
    userId: string,
    sessionId: string,
    newPassword: string,
    currentPassword: string | undefined,
  ): Promise<void> {
    const users = this.dataSource.getRepository(User);
    const user = await users.findOneOrFail({ where: { id: userId } });
    if (user.passwordHash) {
      if (
        !currentPassword ||
        !(await verifyPassword(currentPassword, user.passwordHash))
      ) {
        throw new UnauthorizedException({
          code: 'wrong_password',
          message: 'The current password is not right.',
        });
      }
      if (await verifyPassword(newPassword, user.passwordHash)) {
        throw new ConflictException({
          code: 'same_password',
          message: 'That is the password you have now. Choose another.',
        });
      }
    }
    const changing = !!user.passwordHash;
    user.passwordHash = await hashPassword(newPassword);
    await users.save(user);
    await this.dataSource
      .getRepository(RefreshToken)
      .update(
        { userId, familyId: Not(sessionId), revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    // A changed password usually means the old one may be known to someone:
    // the keys made with it stop working too. (Not for a first password.)
    if (changing) {
      await this.dataSource
        .getRepository(ApiKey)
        .update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
    }
  }

  /** A new token for the account, mailed by the caller; null to wait. */
  private async issue(
    user: User,
    purpose: EmailTokenPurpose,
  ): Promise<string | null> {
    const tokens = this.dataSource.getRepository(EmailToken);
    const recent = await tokens.count({
      where: {
        userId: user.id,
        purpose,
        createdAt: MoreThan(new Date(Date.now() - COOLDOWN)),
      },
    });
    if (recent > 0) return null;
    const token = randomToken(32);
    await tokens.insert({
      userId: user.id,
      purpose,
      email: user.email,
      tokenHash: sha256Hex(token),
      expiresAt: new Date(Date.now() + LIFETIME[purpose]),
      usedAt: null,
    });
    return token;
  }

  /** The token's row, marked used; or the same refusal for every way it fails. */
  private async consume(
    repository: Repository<EmailToken>,
    token: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailToken> {
    const row = await repository.findOne({
      where: { tokenHash: sha256Hex(token), purpose },
      lock: { mode: 'pessimistic_write' },
    });
    if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) {
      throw this.badLink();
    }
    row.usedAt = new Date();
    await repository.save(row);
    return row;
  }

  private badLink(): BadRequestException {
    return new BadRequestException({
      code: 'link_invalid',
      message: 'This link has expired or was already used. Ask for a new one.',
    });
  }
}
