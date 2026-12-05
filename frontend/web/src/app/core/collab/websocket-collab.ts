import { Injectable, inject, signal } from '@angular/core';
import {
  COLLAB_CLOSE,
  COLLAB_MESSAGE_COMMENTS,
  COLLAB_MESSAGE_META,
  COLLAB_WS_PATH,
  type CollabMeta,
  type CollabUser,
  presenceColor,
} from '@freagram/shared';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import { encodeAwarenessUpdate } from 'y-protocols/awareness';
import { WebsocketProvider } from 'y-websocket';
import { AuthService } from '../auth/auth.service';
import {
  CollabConnector,
  CollabDocument,
  type CollabEnd,
  type CollabSession,
} from './collab-session';

/** Renewing the session this often in a row without getting in is a dead end. */
const MAX_RENEWALS = 3;
/** Message type of a presence ("awareness") update in the sync protocol. */
const MESSAGE_AWARENESS = 1;

interface PresenceChange {
  added: number[];
  updated: number[];
  removed: number[];
}

/**
 * A live session over a WebSocket, speaking the Yjs sync protocol with the
 * API (`y-websocket` does the reconnecting and resynchronising).
 */
export class WebSocketCollabSession
  extends CollabDocument
  implements CollabSession
{
  readonly synced = signal(false);
  readonly connected = signal(false);
  readonly meta = signal<CollabMeta | null>(null);
  readonly commentsRevision = signal(0);
  readonly ended = signal<CollabEnd | null>(null);

  private readonly provider: WebsocketProvider;
  private renewals = 0;
  private destroyed = false;

  constructor(
    url: string,
    diagramId: string,
    me: CollabUser,
    /** Renews the sign-in session; false if it could not be renewed. */
    private readonly renewSession: () => Promise<boolean>,
    /** The browser's WebSocket; tests bring their own. */
    socket: typeof WebSocket = WebSocket,
  ) {
    super(me);
    this.provider = new WebsocketProvider(url, diagramId, this.doc, {
      awareness: this.awareness,
      // Tabs talk through the server, which is what checks who may edit.
      disableBc: true,
      WebSocketPolyfill: socket,
    });
    // The server's note on how the stored diagram stands.
    this.provider.messageHandlers[COLLAB_MESSAGE_META] = (_encoder, decoder) =>
      this.onMeta(decoding.readVarString(decoder));
    // "The comments changed": a counter that only grows.
    this.provider.messageHandlers[COLLAB_MESSAGE_COMMENTS] = (
      _encoder,
      decoder,
    ) => this.commentsRevision.set(decoding.readVarUint(decoder));
    // The provider would send every presence change it hears of back to the
    // server, everybody else's included: in a busy diagram, most of the
    // traffic. Only this tab's own presence is news to anyone.
    this.awareness.off('update', this.provider._awarenessUpdateHandler);
    this.awareness.on('update', this.sendOwnPresence);

    this.provider.on('status', ({ status }) => {
      if (status === 'connected') {
        // Presence is announced afresh on every connection: the others
        // have forgotten this tab while it was away.
        this.announce();
        return;
      }
      this.connected.set(false);
      if (status === 'disconnected') this.forgetOthers();
    });
    this.provider.on('sync', (synced: boolean) => {
      if (synced) {
        this.renewals = 0;
        this.synced.set(true);
      }
      this.connected.set(synced);
    });
    this.provider.on('connection-close', (event) => {
      if (event?.code === COLLAB_CLOSE.accessChanged)
        this.end('access-changed');
    });
    // Close codes that mean "do not simply reconnect".
    this.provider.on('closed', ({ code }) => void this.onClosed(code));
  }

  override destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.awareness.off('update', this.sendOwnPresence);
    // Says goodbye on the way out, so the others see this tab leave at once.
    this.provider.destroy();
    super.destroy();
  }

  /**
   * Forgets how recent everybody else's presence was. The provider has just
   * dropped them from view; without this, what the server says about them
   * after reconnecting ("still here, nothing new") would be taken for old
   * news, and they would stay invisible until they next moved.
   */
  private forgetOthers(): void {
    for (const clientId of [...this.awareness.meta.keys()]) {
      if (clientId !== this.doc.clientID) this.awareness.meta.delete(clientId);
    }
  }

  private readonly sendOwnPresence = (change: PresenceChange): void => {
    const mine = this.doc.clientID;
    const about = [...change.added, ...change.updated, ...change.removed];
    const socket = this.provider.ws;
    if (
      !about.includes(mine) ||
      !this.provider.wsconnected ||
      !socket ||
      socket.readyState !== socket.OPEN
    ) {
      return;
    }
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      encodeAwarenessUpdate(this.awareness, [mine]),
    );
    socket.send(encoding.toUint8Array(encoder));
  };

  private onMeta(json: string): void {
    let meta: CollabMeta;
    try {
      meta = JSON.parse(json) as CollabMeta;
    } catch {
      return;
    }
    this.meta.set(meta);
    // Tell the server, on every reconnect, which document this tab holds.
    this.provider.params = { epoch: String(meta.epoch) };
  }

  private async onClosed(code: number): Promise<void> {
    if (this.destroyed || this.ended()) return;
    switch (code) {
      case COLLAB_CLOSE.unauthenticated: {
        // The access cookie has expired (connections outlive it): renew
        // the session, then come back.
        const renewed =
          ++this.renewals <= MAX_RENEWALS && (await this.renewSession());
        if (this.destroyed) return;
        if (renewed) this.provider.connect();
        else this.end('unavailable');
        return;
      }
      case COLLAB_CLOSE.reset:
        this.end('reset');
        return;
      case COLLAB_CLOSE.overloaded:
        this.end('unavailable');
        return;
      default:
        this.end('gone');
    }
  }

  private end(reason: CollabEnd): void {
    if (this.destroyed || this.ended()) return;
    this.connected.set(false);
    this.provider.disconnect();
    this.ended.set(reason);
  }
}

/** Opens live sessions against this site's own API. */
@Injectable()
export class WebSocketCollabConnector extends CollabConnector {
  private readonly auth = inject(AuthService);

  open(diagramId: string, options: { canEdit: boolean }): CollabSession {
    const user = this.auth.user();
    if (!user) throw new Error('Live editing needs a signed-in user');
    const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return new WebSocketCollabSession(
      `${scheme}//${window.location.host}${COLLAB_WS_PATH}`,
      diagramId,
      {
        id: user.id,
        name: user.name,
        avatarUrl: user.avatarUrl,
        ...presenceColor(user.id),
        canEdit: options.canEdit,
      },
      async () => {
        const renewed = await this.auth.refreshSession();
        if (!renewed) void this.auth.sessionExpired();
        return renewed;
      },
    );
  }
}
