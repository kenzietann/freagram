import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import { DiagramsService } from './diagrams.service';

const PURGE_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Empties the trash of diagrams older than the retention period, once at
 * start-up and then hourly. Safe to run on several instances at once: the
 * purge is a single idempotent DELETE.
 */
@Injectable()
export class TrashPurgeService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger('TrashPurge');
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly diagrams: DiagramsService,
    private readonly config: AppConfig,
  ) {}

  onApplicationBootstrap(): void {
    // Tests drive the purge explicitly.
    if (this.config.isTest) return;
    void this.run();
    this.timer = setInterval(() => void this.run(), PURGE_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async run(): Promise<void> {
    try {
      const purged = await this.diagrams.purgeExpiredTrash();
      if (purged > 0) {
        this.logger.log(`Permanently deleted ${purged} expired diagram(s)`);
      }
    } catch (error) {
      this.logger.error(
        `Trash purge failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
