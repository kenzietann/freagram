import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import { SharingService } from './sharing.service';

const INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Clears out share links that have been revoked or expired for a month.
 * They already grant nothing; this only keeps the table from growing
 * forever. Safe on several instances at once: one idempotent DELETE.
 */
@Injectable()
export class SharingHousekeepingService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger('SharingHousekeeping');
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly sharing: SharingService,
    private readonly config: AppConfig,
  ) {}

  onApplicationBootstrap(): void {
    // Tests drive the purge explicitly.
    if (this.config.isTest) return;
    void this.run();
    this.timer = setInterval(() => void this.run(), INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async run(): Promise<void> {
    try {
      const purged = await this.sharing.purgeDeadLinks();
      if (purged > 0) {
        this.logger.log(`Deleted ${purged} dead share link(s)`);
      }
    } catch (error) {
      this.logger.error(
        `Share link purge failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
