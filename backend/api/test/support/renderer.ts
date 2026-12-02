import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  type IncomingMessage,
  type Server,
  type ServerResponse,
  createServer,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { RendererJob, RendererResult } from '@freagram/shared';

export const RENDERER_TEST_TOKEN = 'e2e-renderer-token-0123456789';

export interface RendererCall {
  path: string;
  token: string | undefined;
  body: RendererJob & { code: string };
}

/** What the fake answers: a status and a JSON body, or a dropped connection. */
export type FakeAnswer =
  | { status: number; body: unknown; delayMs?: number }
  | 'drop';

export interface FakeRenderer {
  url: string;
  /** Every request received, oldest first. */
  calls: RendererCall[];
  /** Decides the answer; the default draws a tiny picture of the request. */
  answer: (call: RendererCall) => FakeAnswer;
  reset(): void;
  close(): Promise<void>;
}

/** A 1×1 transparent PNG. */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

function drawn(job: RendererJob): RendererResult {
  if (job.format === 'png') {
    return {
      ok: true,
      format: 'png',
      data: TINY_PNG.toString('base64'),
      width: 100 * job.scale,
      height: 50 * job.scale,
      scale: job.scale,
    };
  }
  return {
    ok: true,
    format: 'svg',
    // Echoes the options so tests can see what was asked for.
    data: `<svg xmlns="http://www.w3.org/2000/svg" data-theme="${job.theme}" data-layout="${job.layout}" data-background="${job.background}"><text>${job.code.length} characters</text></svg>`,
    width: 100,
    height: 50,
    scale: 1,
  };
}

export function defaultAnswer(call: RendererCall): FakeAnswer {
  if (call.path === '/validate') {
    return {
      status: 200,
      body: { valid: true, kind: 'flowchart', diagramType: 'flowchart-v2' },
    };
  }
  return { status: 200, body: drawn(call.body) };
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null');
}

/**
 * Stands in for the renderer service: speaks its protocol, records what it
 * was asked, and answers whatever the test decides — including the failures
 * that are hard to provoke in the real one.
 */
export async function startFakeRenderer(): Promise<FakeRenderer> {
  const fake: FakeRenderer = {
    url: '',
    calls: [],
    answer: defaultAnswer,
    reset() {
      fake.calls.length = 0;
      fake.answer = defaultAnswer;
    },
    close: () =>
      new Promise((resolve) => {
        for (const timer of timers) clearTimeout(timer);
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  /** Delayed answers still pending: must not outlive the server. */
  const timers = new Set<NodeJS.Timeout>();

  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    const call: RendererCall = {
      path: request.url ?? '',
      token: request.headers['x-renderer-token'] as string | undefined,
      body: (await readJson(request)) as RendererCall['body'],
    };
    fake.calls.push(call);
    const answer = fake.answer(call);
    if (answer === 'drop') {
      request.socket.destroy();
      return;
    }
    if (answer.delayMs) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          resolve();
        }, answer.delayMs);
        timers.add(timer);
      });
    }
    if (response.destroyed) return;
    response.writeHead(answer.status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(answer.body));
  };

  const server: Server = createServer((request, response) => {
    handle(request, response).catch(() => response.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

export interface RealRenderer {
  url: string;
  stop(): Promise<void>;
}

/**
 * Starts the real renderer service (headless Chromium and all) as its own
 * process, the way it runs in production. Needs `nx build renderer` — the
 * `api:e2e` target takes care of that.
 */
export async function startRealRenderer(): Promise<RealRenderer> {
  const root = path.resolve(__dirname, '../../../..');
  const entry = path.join(root, 'dist/backend/renderer/main.js');
  if (!existsSync(entry)) {
    throw new Error(
      'The renderer is not built. Run: npx nx build renderer (npx nx run api:e2e does it for you)',
    );
  }
  const port = await freePort();
  const child: ChildProcess = spawn(process.execPath, [entry], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      RENDERER_HOST: '127.0.0.1',
      RENDERER_PORT: String(port),
      RENDERER_TOKEN: RENDERER_TEST_TOKEN,
      RENDERER_POOL_SIZE: '2',
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const url = `http://127.0.0.1:${port}`;
  const stop = () =>
    new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once('exit', () => resolve());
      child.kill('SIGTERM');
    });

  const deadline = Date.now() + 30_000;
  for (;;) {
    if (child.exitCode !== null) {
      throw new Error(`The renderer exited with code ${child.exitCode}`);
    }
    try {
      const health = await fetch(`${url}/health`);
      if (health.ok) return { url, stop };
    } catch {
      // Not listening yet.
    }
    if (Date.now() > deadline) {
      await stop();
      throw new Error('The renderer did not become healthy in 30 s');
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}
