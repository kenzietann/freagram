import type { AddressInfo } from 'node:net';
import {
  COLLAB_MESSAGE_COMMENTS,
  COLLAB_MESSAGE_META,
  COLLAB_TEXT,
  COLLAB_WS_PATH,
  type CollabMeta,
  type CollabUser,
} from '@freagram/shared';
import * as decoding from 'lib0/decoding';
import WebSocket from 'ws';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import type { CookieJar } from './cookie-jar';
import type { TestApp } from './test-app';
import { TEST_APP_URL } from './test-env';

/**
 * Puts the test app on a real port (WebSockets need one) and returns where
 * live collaboration is found on it: `ws://127.0.0.1:<port>/ws/diagrams`.
 */
export async function liveUrl(testApp: TestApp): Promise<string> {
  const server = testApp.app.getHttpServer();
  if (!server.listening) await testApp.app.listen(0, '127.0.0.1');
  const { port } = server.address() as AddressInfo;
  return `ws://127.0.0.1:${port}${COLLAB_WS_PATH}`;
}

/** What a browser sends along with a WebSocket handshake. */
export function browserHeaders(
  jar: CookieJar | null,
  origin: string | null = TEST_APP_URL,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (origin !== null) headers.Origin = origin;
  const cookie = jar?.header(COLLAB_WS_PATH);
  if (cookie) headers.Cookie = cookie;
  return headers;
}

/** How the server answered somebody knocking. */
export type Answer =
  /** The handshake itself was refused, with this HTTP status. */
  | { kind: 'refused'; status: number }
  /** Let in at the door, then shown out with this close code. */
  | { kind: 'closed'; code: number; reason: string; received: number }
  /** Still open after a moment. */
  | { kind: 'open'; socket: WebSocket };

/**
 * Opens a plain WebSocket and reports what the server made of it. Counts
 * what was received before a close: someone who is turned away must not
 * have been sent anything first.
 */
export function knock(
  url: string,
  headers: Record<string, string>,
  settleMs = 400,
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { headers });
    let received = 0;
    let timer: NodeJS.Timeout | undefined;
    socket.on('message', () => received++);
    socket.on('unexpected-response', (_request, response) => {
      response.resume();
      resolve({ kind: 'refused', status: response.statusCode ?? 0 });
    });
    socket.on('open', () => {
      timer = setTimeout(() => resolve({ kind: 'open', socket }), settleMs);
    });
    socket.on('close', (code, reason) => {
      clearTimeout(timer);
      resolve({ kind: 'closed', code, reason: reason.toString(), received });
    });
    socket.on('error', (error) => {
      // 'unexpected-response' is followed by an error: already answered.
      if (!/Unexpected server response/.test(error.message)) reject(error);
    });
  });
}

export interface Presence {
  clientId: number;
  user: CollabUser;
  cursor?: unknown;
  [key: string]: unknown;
}

/**
 * A browser tab editing a diagram live: the real `y-websocket` client the
 * web app uses, with a signed-in person's cookies.
 */
export class LiveClient {
  readonly doc = new Y.Doc();
  readonly text = this.doc.getText(COLLAB_TEXT);
  readonly provider: WebsocketProvider;
  /** The server's latest word on the stored diagram. */
  meta: CollabMeta | null = null;
  /** The latest "the comments changed" note: 0 before any. */
  commentsRevision = 0;
  /** Every time the server closed the connection, oldest first. */
  readonly closes: Array<{ code: number; reason: string }> = [];

  constructor(
    url: string,
    jar: CookieJar | null,
    diagramId: string,
    options: { origin?: string | null; params?: Record<string, string> } = {},
  ) {
    const headers = browserHeaders(jar, options.origin);
    class BrowserSocket extends WebSocket {
      constructor(address: string | URL, protocols?: string | string[]) {
        super(address, protocols, { headers });
      }
    }
    this.provider = new WebsocketProvider(url, diagramId, this.doc, {
      // A structural match for the browser's WebSocket, as far as the
      // provider uses it.
      WebSocketPolyfill:
        BrowserSocket as unknown as typeof globalThis.WebSocket,
      disableBc: true,
      params: options.params ?? {},
    });
    this.provider.messageHandlers[COLLAB_MESSAGE_META] = (
      _encoder,
      decoder,
    ) => {
      this.meta = JSON.parse(decoding.readVarString(decoder)) as CollabMeta;
    };
    this.provider.messageHandlers[COLLAB_MESSAGE_COMMENTS] = (
      _encoder,
      decoder,
    ) => {
      this.commentsRevision = decoding.readVarUint(decoder);
    };
    this.provider.on('connection-close', (event) => {
      if (event) this.closes.push({ code: event.code, reason: event.reason });
    });
    // What a real tab does: say who it is whenever it (re)connects, and
    // forget how recent the others' presence was whenever it is cut off
    // (or "still here, nothing new" would look like old news afterwards).
    this.provider.on('status', ({ status }) => {
      if (status === 'connected') this.announce({});
      if (status !== 'disconnected') return;
      for (const clientId of [...this.awareness.meta.keys()]) {
        if (clientId !== this.doc.clientID)
          this.awareness.meta.delete(clientId);
      }
    });
  }

  get awareness() {
    return this.provider.awareness;
  }

  get code(): string {
    return this.text.toString();
  }

  get lastClose(): { code: number; reason: string } | undefined {
    return this.closes.at(-1);
  }

  /** Resolves once this tab has the server's document. */
  async synced(): Promise<this> {
    await waitFor(() => this.provider.synced, 'the client to sync');
    return this;
  }

  /** Publishes presence fields (the server decides what becomes of them). */
  announce(fields: Record<string, unknown>): void {
    this.awareness.setLocalState({
      ...(this.awareness.getLocalState() ?? {}),
      ...fields,
    });
  }

  /** Everybody else this tab believes to be present. */
  get others(): Presence[] {
    return [...this.awareness.getStates()]
      .filter(([clientId]) => clientId !== this.doc.clientID)
      .map(([clientId, state]) => ({ clientId, ...state }) as Presence);
  }

  type(text: string, at = this.text.length): void {
    this.text.insert(at, text);
  }

  /** Closes the tab. Harmless to call again. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.provider.destroy();
    this.doc.destroy();
  }
  private closed = false;
}

/** Polls until `check` holds; fails with what it was waiting for. */
export async function waitFor(
  check: () => boolean | Promise<boolean>,
  what: string,
  timeoutMs = 5000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}
