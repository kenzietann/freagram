import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  ServiceUnavailableException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfig } from '../config/app-config';

/**
 * The connection to Redis, where sign-ups wait for their address to be
 * confirmed. Connected on first use; a Redis that cannot be reached makes
 * signing up unavailable, nothing else.
 */
@Injectable()
export class RedisService implements OnApplicationShutdown {
  private readonly logger = new Logger('Redis');
  private connection: Redis | null = null;

  constructor(private readonly config: AppConfig) {}

  /** The client, or a 503 that says signing up is unavailable for now. */
  async client(): Promise<Redis> {
    if (!this.connection) {
      this.connection = new Redis(this.config.redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        connectTimeout: 3000,
        enableOfflineQueue: false,
      });
      this.connection.on('error', (error) =>
        this.logger.warn(`Redis: ${error.message}`),
      );
    }
    if (this.connection.status === 'wait' || this.connection.status === 'end') {
      try {
        await this.connection.connect();
      } catch {
        // (Tried again on the next request.)
      }
    }
    if (this.connection.status !== 'ready') {
      throw new ServiceUnavailableException({
        code: 'signup_unavailable',
        message:
          'Signing up is not available right now. Try again in a few minutes.',
      });
    }
    return this.connection;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.connection?.quit().catch(() => undefined);
  }
}
