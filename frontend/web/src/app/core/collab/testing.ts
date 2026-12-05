import { signal } from '@angular/core';
import {
  type CollabMeta,
  type CollabUser,
  presenceColor,
  textHash,
} from '@freagram/shared';
import * as Y from 'yjs';
import {
  CollabConnector,
  CollabDocument,
  type CollabEnd,
  type CollabSession,
} from './collab-session';

export function aCollabUser(overrides: Partial<CollabUser> = {}): CollabUser {
  const id = overrides.id ?? 'u1';
  return {
    id,
    name: 'Ada Lovelace',
    avatarUrl: null,
    ...presenceColor(id),
    canEdit: true,
    ...overrides,
  };
}

/**
 * A live session without a network: the test plays the server (and the
 * other people) by calling the `server…` and `someone…` methods.
 */
export class FakeCollabSession extends CollabDocument implements CollabSession {
  readonly synced = signal(false);
  readonly connected = signal(false);
  readonly meta = signal<CollabMeta | null>(null);
  readonly commentsRevision = signal(0);
  readonly ended = signal<CollabEnd | null>(null);
  destroyed = false;

  /** The other people's tabs, by client id. */
  private readonly remote = new Y.Doc();
  private nextClientId = 1000;

  constructor(
    readonly diagramId: string,
    readonly canEdit: boolean,
  ) {
    super(aCollabUser({ canEdit }));
    // Whatever is typed here reaches "the server" at once.
    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin !== this.remote && this.connected()) {
        Y.applyUpdate(this.remote, update, this);
      }
    });
    this.remote.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin !== this && this.connected()) {
        Y.applyUpdate(this.doc, update, this.remote);
      }
    });
  }

  /** The server's copy of the text. */
  get serverText(): string {
    return this.remote.getText('code').toString();
  }

  /** The connection is up and the server's document has arrived. */
  serverSyncs(code: string, meta: Partial<CollabMeta> = {}): void {
    const text = this.remote.getText('code');
    this.remote.transact(() => {
      text.delete(0, text.length);
      text.insert(0, code);
    });
    Y.applyUpdate(this.doc, Y.encodeStateAsUpdate(this.remote), this.remote);
    this.meta.set({
      title: 'Checkout flow',
      theme: 'default',
      layout: 'elk',
      version: 1,
      savedHash: textHash(code),
      savedAt: '2026-01-02T00:00:00.000Z',
      epoch: 1,
      ...meta,
    });
    this.connected.set(true);
    this.synced.set(true);
  }

  /** The server reports on the stored diagram (a save, a rename…). */
  serverSays(meta: Partial<CollabMeta>): void {
    const current = this.meta();
    if (!current) throw new Error('Not synced yet');
    this.meta.set({ ...current, ...meta });
  }

  /** The server saved what it has: everything typed so far. */
  serverSaves(version: number): void {
    this.serverSays({
      version,
      savedHash: textHash(this.serverText),
      savedAt: '2026-01-02T00:05:00.000Z',
    });
  }

  /** Somebody else edits the text. */
  someoneTypes(insert: string, at?: number): void {
    const text = this.remote.getText('code');
    text.insert(at ?? text.length, insert);
  }

  /** Somebody else (or an agent) replaces the whole text. */
  someoneRewrites(code: string): void {
    const text = this.remote.getText('code');
    this.remote.transact(() => {
      text.delete(0, text.length);
      text.insert(0, code);
    });
  }

  /** Somebody else shows up (or, with `null`, leaves). */
  someoneIs(user: CollabUser | null, clientId = this.nextClientId++): number {
    const states = this.awareness.getStates();
    if (user) states.set(clientId, { user });
    else states.delete(clientId);
    this.awareness.emit('change', [
      { added: user ? [clientId] : [], updated: [], removed: [] },
      'test',
    ]);
    return clientId;
  }

  connectionDrops(): void {
    this.connected.set(false);
  }

  /** Back online: what was typed on either side meanwhile is exchanged. */
  connectionReturns(): void {
    Y.applyUpdate(this.remote, Y.encodeStateAsUpdate(this.doc), this);
    this.connected.set(true);
    Y.applyUpdate(this.doc, Y.encodeStateAsUpdate(this.remote), this.remote);
  }

  serverEnds(reason: CollabEnd): void {
    this.connected.set(false);
    this.ended.set(reason);
  }

  override destroy(): void {
    this.destroyed = true;
    this.remote.destroy();
    super.destroy();
  }
}

/** Hands out fake sessions and remembers them, newest last. */
export class FakeCollabConnector extends CollabConnector {
  readonly sessions: FakeCollabSession[] = [];

  open(diagramId: string, options: { canEdit: boolean }): FakeCollabSession {
    const session = new FakeCollabSession(diagramId, options.canEdit);
    this.sessions.push(session);
    return session;
  }

  /** The session that is open right now. */
  get session(): FakeCollabSession {
    const session = this.sessions.at(-1);
    if (!session) throw new Error('No live session was opened');
    return session;
  }
}
