import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { RendererConfig } from '../config/renderer-config';
import {
  RenderTimeoutError,
  RendererBusyError,
  RendererUnavailableError,
} from './errors';
import {
  RENDER_PAGE_FACTORY,
  type RenderPage,
  type RenderPageFactory,
} from './render-page';

interface Slot {
  page: RenderPage;
  uses: number;
}

interface Waiter {
  resolve(slot: Slot): void;
  reject(error: Error): void;
}

export interface PoolStats {
  /** Pages that exist: idle, busy or being opened. */
  pages: number;
  idle: number;
  busy: number;
  waiting: number;
}

/**
 * A fixed number of browser pages, lent out one job at a time.
 *
 * - At most `poolSize` diagrams are drawn at once; at most `queueLimit` more
 *   wait their turn. Beyond that jobs are refused straight away — a renderer
 *   that accepts everything only fails later and for everyone.
 * - A job that outlives the timeout loses its page: the page is closed (which
 *   stops whatever it was doing) and replaced by a fresh one.
 * - Pages are replaced after a number of uses, and whenever a job fails in a
 *   way that leaves the page's state in doubt.
 */
@Injectable()
export class PagePool implements OnApplicationShutdown {
  private readonly logger = new Logger('PagePool');
  private readonly idle: Slot[] = [];
  private readonly waiters: Waiter[] = [];
  /** Slots that exist or are being created. */
  private live = 0;
  private busy = 0;
  private closed = false;
  /** The warm-up, while it is still opening its page. */
  private warming: Promise<void> | null = null;

  constructor(
    private readonly config: RendererConfig,
    @Inject(RENDER_PAGE_FACTORY) private readonly factory: RenderPageFactory,
  ) {}

  get stats(): PoolStats {
    return {
      pages: this.live,
      idle: this.idle.length,
      busy: this.busy,
      waiting: this.waiters.length,
    };
  }

  /**
   * Runs `job` on a page of its own, within the time limit.
   *
   * @throws RendererBusyError        no page is free and the line is full
   * @throws RenderTimeoutError       the job took too long
   * @throws RendererUnavailableError the pool is shut down or has no browser
   */
  async run<T>(job: (page: RenderPage) => Promise<T>): Promise<T> {
    const slot = await this.acquire();
    this.busy++;
    let timer: NodeJS.Timeout | undefined;
    let healthy = true;
    try {
      return await Promise.race([
        job(slot.page),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new RenderTimeoutError(this.config.timeoutMs)),
            this.config.timeoutMs,
          );
        }),
      ]);
    } catch (error) {
      // Timed out, crashed, or threw in a way the page script never does on
      // its own: do not trust this page with the next job.
      healthy = false;
      throw error;
    } finally {
      clearTimeout(timer);
      this.busy--;
      slot.uses++;
      if (healthy && slot.uses < this.config.pageMaxUses && !this.closed) {
        this.release(slot);
      } else {
        this.retire(slot);
      }
    }
  }

  /**
   * Opens the first page ahead of the first job, so that a browser that
   * cannot start is noticed when the service boots — not by a user.
   */
  warmUp(): Promise<void> {
    if (this.closed || this.live > 0) return Promise.resolve();
    this.warming ??= this.open()
      .then(
        (slot) => {
          if (this.closed) this.retire(slot);
          else this.release(slot);
        },
        () => {
          // Already logged by open(); the health check now reports it.
        },
      )
      .finally(() => {
        this.warming = null;
      });
    return this.warming;
  }

  async onApplicationShutdown(): Promise<void> {
    this.closed = true;
    await this.warming;
    for (const waiter of this.waiters.splice(0)) {
      waiter.reject(
        new RendererUnavailableError('The renderer is shutting down.'),
      );
    }
    await Promise.all(this.idle.splice(0).map((slot) => slot.page.close()));
    await this.factory.shutdown();
  }

  private async acquire(): Promise<Slot> {
    // A page that is being warmed up is about to be free: wait for it rather
    // than count it as busy.
    if (this.warming) await this.warming;
    return this.take();
  }

  private take(): Promise<Slot> {
    if (this.closed) {
      return Promise.reject(
        new RendererUnavailableError('The renderer is shutting down.'),
      );
    }
    const free = this.idle.pop();
    if (free) return Promise.resolve(free);
    if (this.live < this.config.poolSize) return this.open();
    if (this.waiters.length >= this.config.queueLimit) {
      return Promise.reject(new RendererBusyError());
    }
    return new Promise<Slot>((resolve, reject) => {
      this.waiters.push({ resolve, reject });
    });
  }

  private async open(): Promise<Slot> {
    this.live++;
    try {
      return { page: await this.factory.create(), uses: 0 };
    } catch (error) {
      this.live--;
      // Shutting down while a page was opening is not worth a log line.
      if (!this.closed) {
        this.logger.error(
          `Could not open a render page: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      throw new RendererUnavailableError();
    }
  }

  private release(slot: Slot): void {
    const next = this.waiters.shift();
    if (next) next.resolve(slot);
    else this.idle.push(slot);
  }

  /** Closes a page and, if someone is waiting, opens a new one for them. */
  private retire(slot: Slot): void {
    this.live--;
    void slot.page.close();
    if (this.closed) return;
    const next = this.waiters.shift();
    if (next) this.open().then(next.resolve, next.reject);
  }
}
