import { Logger } from '@nestjs/common';
import type {
  RendererJob,
  RendererResult,
  ValidationResultDto,
} from '@freagram/shared';
import { RendererConfig } from '../config/renderer-config';
import {
  RenderTimeoutError,
  RendererBusyError,
  RendererUnavailableError,
} from './errors';
import { PagePool } from './page-pool';
import type { RenderPage, RenderPageFactory } from './render-page';

const OK: RendererResult = {
  ok: true,
  format: 'svg',
  data: '<svg/>',
  width: 1,
  height: 1,
  scale: 1,
};

class FakePage implements RenderPage {
  closed = false;
  constructor(readonly id: number) {}
  render(_job: RendererJob): Promise<RendererResult> {
    return Promise.resolve(OK);
  }
  validate(_code: string): Promise<ValidationResultDto> {
    return Promise.resolve({
      valid: true,
      kind: 'flowchart',
      diagramType: 'flowchart-v2',
    });
  }
  close(): Promise<void> {
    this.closed = true;
    return Promise.resolve();
  }
}

class FakeFactory implements RenderPageFactory {
  readonly pages: FakePage[] = [];
  state: RenderPageFactory['state'] = 'idle';
  failNext = false;
  shutDown = false;

  create(): Promise<RenderPage> {
    if (this.failNext) {
      this.failNext = false;
      this.state = 'down';
      return Promise.reject(new Error('Chromium is not installed'));
    }
    this.state = 'up';
    const page = new FakePage(this.pages.length + 1);
    this.pages.push(page);
    return Promise.resolve(page);
  }
  shutdown(): Promise<void> {
    this.shutDown = true;
    return Promise.resolve();
  }
}

/** A promise whose settling is in the test's hands. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

function poolWith(env: Record<string, string> = {}) {
  const factory = new FakeFactory();
  const config = RendererConfig.fromEnv({
    RENDERER_POOL_SIZE: '2',
    RENDERER_QUEUE_LIMIT: '2',
    RENDERER_TIMEOUT_MS: '100',
    ...env,
  });
  return { factory, pool: new PagePool(config, factory) };
}

describe('PagePool', () => {
  let logged: jest.SpyInstance;
  beforeEach(() => {
    logged = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('opens a page on demand and reuses it', async () => {
    const { pool, factory } = poolWith();
    const used: number[] = [];
    for (let job = 0; job < 3; job++) {
      await pool.run((page) => {
        used.push((page as FakePage).id);
        return Promise.resolve();
      });
    }
    expect(used).toEqual([1, 1, 1]);
    expect(factory.pages).toHaveLength(1);
    expect(pool.stats).toEqual({ pages: 1, idle: 1, busy: 0, waiting: 0 });
  });

  it('draws at most `poolSize` diagrams at once and queues the rest', async () => {
    const { pool, factory } = poolWith();
    const gates = [deferred<string>(), deferred<string>(), deferred<string>()];
    const started: number[] = [];
    const runs = gates.map((gate, index) =>
      pool.run(() => {
        started.push(index);
        return gate.promise;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1]);
    expect(pool.stats).toEqual({ pages: 2, idle: 0, busy: 2, waiting: 1 });

    gates[0].resolve('a');
    await tick();
    // The waiting job gets the page that was just freed.
    expect(started).toEqual([0, 1, 2]);
    expect(factory.pages).toHaveLength(2);

    gates[1].resolve('b');
    gates[2].resolve('c');
    expect(await Promise.all(runs)).toEqual(['a', 'b', 'c']);
    expect(pool.stats).toEqual({ pages: 2, idle: 2, busy: 0, waiting: 0 });
  });

  it('refuses work beyond the waiting line instead of piling it up', async () => {
    const { pool } = poolWith();
    const gate = deferred<void>();
    const accepted = Array.from({ length: 4 }, () =>
      pool.run(() => gate.promise),
    );
    await tick();
    expect(pool.stats).toMatchObject({ busy: 2, waiting: 2 });

    await expect(pool.run(() => Promise.resolve())).rejects.toBeInstanceOf(
      RendererBusyError,
    );

    gate.resolve();
    await Promise.all(accepted);
    // With room again, work is accepted again.
    await expect(pool.run(() => Promise.resolve('ok'))).resolves.toBe('ok');
  });

  it('stops a job that takes too long and replaces its page', async () => {
    const { pool, factory } = poolWith({ RENDERER_TIMEOUT_MS: '100' });
    const never = new Promise<void>(() => undefined);
    await expect(pool.run(() => never)).rejects.toBeInstanceOf(
      RenderTimeoutError,
    );
    // Closing the page is what actually stops the runaway diagram.
    expect(factory.pages[0].closed).toBe(true);
    expect(pool.stats).toEqual({ pages: 0, idle: 0, busy: 0, waiting: 0 });

    const next = await pool.run((page) =>
      Promise.resolve((page as FakePage).id),
    );
    expect(next).toBe(2);
  });

  it('gives a waiting job a fresh page when the one ahead of it timed out', async () => {
    const { pool, factory } = poolWith({
      RENDERER_POOL_SIZE: '1',
      RENDERER_TIMEOUT_MS: '100',
    });
    const stuck = pool.run(() => new Promise<void>(() => undefined));
    const waiting = pool.run((page) => Promise.resolve((page as FakePage).id));
    await expect(stuck).rejects.toBeInstanceOf(RenderTimeoutError);
    await expect(waiting).resolves.toBe(2);
    expect(factory.pages[0].closed).toBe(true);
    expect(factory.pages[1].closed).toBe(false);
  });

  it('does not reuse a page after a job failed on it', async () => {
    const { pool, factory } = poolWith();
    await expect(
      pool.run(() => Promise.reject(new Error('Target crashed'))),
    ).rejects.toThrow('Target crashed');
    expect(factory.pages[0].closed).toBe(true);
    await pool.run(() => Promise.resolve());
    expect(factory.pages).toHaveLength(2);
  });

  it('replaces a page after a set number of uses', async () => {
    const { pool, factory } = poolWith({ RENDERER_PAGE_MAX_USES: '3' });
    const used: number[] = [];
    for (let job = 0; job < 7; job++) {
      await pool.run((page) => {
        used.push((page as FakePage).id);
        return Promise.resolve();
      });
    }
    expect(used).toEqual([1, 1, 1, 2, 2, 2, 3]);
    expect(factory.pages.map((page) => page.closed)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('reports that it is unavailable when no page can be opened, and recovers', async () => {
    const { pool, factory } = poolWith();
    factory.failNext = true;
    await expect(pool.run(() => Promise.resolve())).rejects.toBeInstanceOf(
      RendererUnavailableError,
    );
    expect(pool.stats.pages).toBe(0);
    // The reason is logged for operators, not handed to callers.
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining('Chromium is not installed'),
    );

    await expect(pool.run(() => Promise.resolve('ok'))).resolves.toBe('ok');
  });

  it('warms up one page ahead of the first job', async () => {
    const { pool, factory } = poolWith();
    await pool.warmUp();
    expect(pool.stats).toEqual({ pages: 1, idle: 1, busy: 0, waiting: 0 });
    await pool.warmUp();
    expect(factory.pages).toHaveLength(1);

    const failing = poolWith();
    failing.factory.failNext = true;
    await expect(failing.pool.warmUp()).resolves.toBeUndefined();
    expect(failing.factory.state).toBe('down');
  });

  it('lets the first job wait for the warm-up instead of refusing it', async () => {
    // One page, nobody may queue — and that one page is still being opened.
    const { pool, factory } = poolWith({
      RENDERER_POOL_SIZE: '1',
      RENDERER_QUEUE_LIMIT: '0',
    });
    const warming = pool.warmUp();
    const first = pool.run((page) => Promise.resolve((page as FakePage).id));
    await warming;
    await expect(first).resolves.toBe(1);
    expect(factory.pages).toHaveLength(1);
  });

  it('closes everything on shutdown and turns new work away', async () => {
    const { pool, factory } = poolWith({ RENDERER_POOL_SIZE: '1' });
    const gate = deferred<void>();
    const running = pool.run(() => gate.promise);
    const waiting = pool.run(() => Promise.resolve());
    await tick();

    await pool.onApplicationShutdown();
    await expect(waiting).rejects.toBeInstanceOf(RendererUnavailableError);
    await expect(pool.run(() => Promise.resolve())).rejects.toBeInstanceOf(
      RendererUnavailableError,
    );
    expect(factory.shutDown).toBe(true);

    // The job that was in flight finishes; its page is closed, not reused.
    gate.resolve();
    await running;
    expect(factory.pages[0].closed).toBe(true);
    expect(pool.stats.pages).toBe(0);
  });
});
