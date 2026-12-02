import { randomInt } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  type ApiKeyDto,
  type ApiScope,
  type CreatedApiKeyDto,
  MAX_ACTIVE_API_KEYS,
  apiKeyPrefixOf,
} from '@freagram/shared';
import { DataSource, IsNull } from 'typeorm';
import { randomToken, safeEqual, sha256Hex } from '../common/crypto';
import { ApiKey } from '../database/entities';
import type { ApiKeyPrincipal } from './principal';

const PREFIX_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const PREFIX_RANDOM_LENGTH = 10;
/** `lastUsedAt` is only as precise as this: one write a minute at most. */
const LAST_USED_GRANULARITY_MS = 60_000;
/** Compared against when a prefix is unknown, so both paths take as long. */
const NO_SUCH_KEY_HASH = sha256Hex('freagram:no-such-key');
const UNIQUE_VIOLATION = '23505';

function newPrefix(): string {
  let random = '';
  for (let index = 0; index < PREFIX_RANDOM_LENGTH; index++) {
    random += PREFIX_ALPHABET[randomInt(PREFIX_ALPHABET.length)];
  }
  return `fg${random}`;
}

function toDto(key: ApiKey): ApiKeyDto {
  return {
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    scopes: [...key.scopes].sort(),
    createdAt: key.createdAt.toISOString(),
    lastUsedAt: key.lastUsedAt ? key.lastUsedAt.toISOString() : null,
  };
}

/**
 * API keys: the credential agents and scripts present as
 * `Authorization: Bearer <key>`.
 *
 * A key is generated here, returned once and never stored — only its SHA-256
 * is. Keys are never written to logs.
 */
@Injectable()
export class ApiKeysService {
  /** When each key's `lastUsedAt` was last written by this process. */
  private readonly touched = new Map<string, number>();

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private get keys() {
    return this.dataSource.getRepository(ApiKey);
  }

  /** The user's active keys, newest first. */
  async list(userId: string): Promise<ApiKeyDto[]> {
    const keys = await this.keys.find({
      where: { userId, revokedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
    return keys.map(toDto);
  }

  async create(
    userId: string,
    body: { name: string; scopes: readonly ApiScope[] },
  ): Promise<CreatedApiKeyDto> {
    const active = await this.keys.countBy({ userId, revokedAt: IsNull() });
    if (active >= MAX_ACTIVE_API_KEYS) {
      throw new ConflictException({
        code: 'too_many_api_keys',
        message: `You have ${MAX_ACTIVE_API_KEYS} active API keys. Revoke one you no longer use first.`,
      });
    }

    // A key that changes or shares diagrams reads them anyway (every change
    // answers with the diagram), so it says so instead of pretending not to.
    const wanted = new Set(body.scopes);
    if (wanted.has('diagrams:write') || wanted.has('diagrams:share')) {
      wanted.add('diagrams:read');
    }
    const scopes = [...wanted].sort();
    // The prefix is random, so a clash is next to impossible — but "next to"
    // is not good enough for a unique column.
    for (let attempt = 0; ; attempt++) {
      const prefix = newPrefix();
      const key = `${prefix}_${randomToken(32)}`;
      try {
        const saved = await this.keys.save(
          this.keys.create({
            userId,
            name: body.name,
            prefix,
            keyHash: sha256Hex(key),
            scopes,
            lastUsedAt: null,
            revokedAt: null,
          }),
        );
        return { ...toDto(saved), key };
      } catch (error) {
        const clash =
          (error as { driverError?: { code?: string } }).driverError?.code ===
          UNIQUE_VIOLATION;
        if (!clash || attempt >= 3) throw error;
      }
    }
  }

  /** Stops the key working, immediately and for good. */
  async revoke(userId: string, id: string): Promise<void> {
    const result = await this.keys.update(
      { id, userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!result.affected) {
      throw new NotFoundException({
        code: 'api_key_not_found',
        message: 'API key not found',
      });
    }
    this.touched.delete(id);
  }

  /**
   * Who a presented key belongs to, or null if it is not a valid, active key.
   */
  async authenticate(presented: string): Promise<ApiKeyPrincipal | null> {
    const prefix = apiKeyPrefixOf(presented);
    if (!prefix) return null;

    const key = await this.keys.findOne({
      where: { prefix, revokedAt: IsNull() },
    });
    const matches = safeEqual(
      sha256Hex(presented),
      key?.keyHash ?? NO_SUCH_KEY_HASH,
    );
    if (!key || !matches) return null;

    await this.touch(key.id);
    return {
      kind: 'apiKey',
      userId: key.userId,
      apiKeyId: key.id,
      apiKeyName: key.name,
      scopes: key.scopes,
    };
  }

  /** Records that the key was used — without a write on every request. */
  private async touch(id: string): Promise<void> {
    const now = Date.now();
    const last = this.touched.get(id) ?? 0;
    if (now - last < LAST_USED_GRANULARITY_MS) return;
    this.touched.set(id, now);
    await this.keys
      .createQueryBuilder()
      .update(ApiKey)
      .set({ lastUsedAt: () => 'now()' })
      .where('id = :id', { id })
      .andWhere(
        `(last_used_at IS NULL OR last_used_at < now() - interval '${LAST_USED_GRANULARITY_MS / 1000} seconds')`,
      )
      .execute();
  }
}
