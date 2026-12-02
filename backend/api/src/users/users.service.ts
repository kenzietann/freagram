import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type {
  ConnectedAccountDto,
  OAuthProvider,
  UserDto,
} from '@freagram/shared';
import { DataSource } from 'typeorm';
import { OAuthAccount, User } from '../database/entities';
import { LiveDocuments } from '../live/live-documents';

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    username: user.username,
    hasPassword: user.passwordHash != null,
    emailVerified: user.emailVerified,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class UsersService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly live: LiveDocuments,
  ) {}

  async getById(userId: string): Promise<User> {
    const user = await this.dataSource
      .getRepository(User)
      .findOne({ where: { id: userId } });
    if (!user) {
      // The account was deleted while a token for it was still valid.
      throw new NotFoundException({
        code: 'user_not_found',
        message: 'This account no longer exists',
      });
    }
    return user;
  }

  async listAccounts(userId: string): Promise<ConnectedAccountDto[]> {
    const accounts = await this.dataSource
      .getRepository(OAuthAccount)
      .find({ where: { userId }, order: { createdAt: 'ASC' } });
    return accounts.map((account) => ({
      provider: account.provider,
      email: account.email,
      connectedAt: account.createdAt.toISOString(),
    }));
  }

  async updateName(userId: string, name: string): Promise<User> {
    const user = await this.getById(userId);
    user.name = name;
    return this.dataSource.getRepository(User).save(user);
  }

  /**
   * Disconnects a sign-in provider. The last way in cannot be removed: a
   * provider stays connected unless the person has a password.
   */
  async disconnectAccount(
    userId: string,
    provider: OAuthProvider,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const accounts = manager.getRepository(OAuthAccount);
      // Lock the user's rows so two concurrent disconnects cannot both pass
      // the "at least one remains" check.
      const all = await accounts.find({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });
      const target = all.find((account) => account.provider === provider);
      if (!target) {
        throw new NotFoundException({
          code: 'account_not_connected',
          message: `No ${provider} account is connected`,
        });
      }
      const user = await manager
        .getRepository(User)
        .findOne({ where: { id: userId } });
      if (all.length <= 1 && !user?.passwordHash) {
        throw new ConflictException({
          code: 'last_sign_in_method',
          message:
            'You cannot disconnect your only sign-in method. Connect another provider first.',
        });
      }
      await accounts.delete({ id: target.id });
    });
  }

  /** Deletes the user and, through foreign keys, everything they own. */
  async deleteAccount(userId: string): Promise<void> {
    // Their diagrams go with them: whoever has one open has to leave it.
    const owned: Array<{ id: string }> = await this.dataSource.query(
      `SELECT id FROM diagrams WHERE owner_id = $1`,
      [userId],
    );
    await this.dataSource.getRepository(User).delete({ id: userId });
    for (const diagram of owned) this.live.closed(diagram.id);
    this.live.userGone(userId);
  }
}
