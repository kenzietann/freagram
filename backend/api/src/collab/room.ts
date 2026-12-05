import { Logger } from '@nestjs/common';
import {
  COLLAB_CLOSE,
  COLLAB_TEXT,
  type CollabMeta,
  MAX_DIAGRAM_BYTES,
  type TextChange,
  isWithinDiagramLimit,
  textChange,
  textHash,
} from '@freagram/shared';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import type { RawData } from 'ws';
import * as Y from 'yjs';
import type { Diagram } from '../database/entities';
import type {
  LiveDiagramStore,
  LiveSaveOutcome,
} from '../diagrams/live-diagram.store';
import { Connection } from './connection';
import {
  type AwarenessEntry,
  MESSAGE_AWARENESS,
  MESSAGE_QUERY_AWARENESS,
  MESSAGE_SYNC,
  awarenessMessage,
  cleanCanvasSelection,
  cleanPointer,
  cleanCursor,
  type RawAwarenessEntry,
  decodeAwarenessUpdate,
  encodeAwarenessEntries,
  commentsMessage,
  metaMessage,
  saysLeft,
  syncStep1Message,
  updateMessage,
} from './protocol';

/** The origin of every change the server itself makes to a document. */
const SERVER = Symbol('server');

/**
 * Anti-abuse bound on a document's collaboration state. An ordinary document
 * is about the size of its text; one that has grown past this is rebuilt
 * from the text alone (see {@link Room.save}).
 */
export const MAX_STATE_BYTES = 8 * 1024 * 1024;
/** After a failed save, try again this much later. */
const SAVE_RETRY_MS = 5000;
/** How often a save re-merges with API writes before backing off. */
const MAX_MERGE_ATTEMPTS = 3;
/** WebSocket close code: "the data does not fit the message type". */
const CLOSE_MALFORMED = 1007;

export interface RoomSettings {
  /** Save this long after the last keystroke… */
  saveDelayMs: number;
  /** …and never later than this after the first unsaved one. */
  saveMaxWaitMs: number;
}

/** What a room tells whoever keeps track of rooms. */
export interface RoomHooks {
  /** A connection is no longer part of the room. */
  left(connection: Connection): void;
  /** The last connection is gone. */
  emptied(room: Room): void;
  /** The room is over: forget it. */
  ended(room: Room): void;
}

interface AwarenessChange {
  added: number[];
  updated: number[];
  removed: number[];
}

function applyChange(text: Y.Text, change: TextChange): void {
  if (change.remove > 0) text.delete(change.index, change.remove);
  if (change.insert) text.insert(change.index, change.insert);
}

/** Names what went wrong without repeating anything a diagram contains. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown error';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? `${error.name} (${code})` : error.name;
}

/**
 * One diagram, open for live editing: its Yjs document, the people
 * connected to it, and the bookkeeping that keeps the database in step.
 *
 * The document holds the source as a `Y.Text`. Everything else a client
 * needs to know about the stored diagram (title, version, whether its text
 * is saved) is sent as {@link CollabMeta} — from the server only.
 *
 * Three rules keep the stored diagram and the live one from drifting apart:
 *
 *  1. Saving is conditional on the stored version the room last saw. If the
 *     diagram was changed through the API meanwhile, the save does not
 *     happen; the API change is merged into the document first.
 *  2. An API change is merged as "an edit made on top of the last saved
 *     state" — which is exactly what it was — so text typed in the same
 *     moment survives next to it.
 *  3. Everything that touches the database runs one after the other.
 */
export class Room {
  private readonly logger = new Logger(Room.name);
  readonly diagramId: string;
  /** The diagram's owner never changes: no need to look it up again. */
  readonly ownerId: string;
  private readonly doc: Y.Doc;
  private readonly text: Y.Text;
  private readonly awareness: awarenessProtocol.Awareness;
  private readonly connections = new Set<Connection>();
  /** Which connection speaks for which awareness client id. */
  private readonly presenceOwners = new Map<number, Connection>();

  // --- What is stored ----------------------------------------------------------------
  /** The stored text, the document state it was saved from, and its version. */
  private savedText: string;
  private savedState: Uint8Array;
  private version: number;
  private meta: CollabMeta;

  // --- What is not stored yet --------------------------------------------------------
  /** Who has typed since the last save. */
  private readonly recentEditors = new Set<string>();
  /** Who the current history entry is credited to so far. */
  private togetherEditors: string[] = [];
  private unsavedSince: number | null = null;
  /** Something may be waiting to be saved (cheap to ask; see `flush`). */
  private pending = false;
  private saveTimer: NodeJS.Timeout | undefined;
  /** Database work, one piece at a time. */
  private queue: Promise<void> = Promise.resolve();
  private over = false;

  /**
   * Opens the diagram for live editing, or returns null if it does not
   * exist (or is in the trash).
   */
  static async load(
    diagramId: string,
    store: LiveDiagramStore,
    settings: RoomSettings,
    hooks: RoomHooks,
  ): Promise<Room | null> {
    const diagram = await store.find(diagramId);
    if (!diagram) return null;
    const stored = await store.loadState(diagramId);

    let doc = new Y.Doc();
    let epoch = stored?.epoch ?? 1;
    let rebuilt = stored === null;
    if (stored) {
      try {
        if (stored.bytes.byteLength > MAX_STATE_BYTES) {
          throw new Error('Stored state is too large');
        }
        Y.applyUpdate(doc, stored.bytes, SERVER);
      } catch {
        // Unusable: begin a new document from the stored text. The new
        // epoch tells clients still holding the old one to start over.
        doc.destroy();
        doc = new Y.Doc();
        epoch = stored.epoch + 1;
        rebuilt = true;
      }
    }

    // The stored text is the truth. If it was changed while nobody was
    // editing live, that becomes one more edit to the document.
    const text = doc.getText(COLLAB_TEXT);
    const change = textChange(text.toString(), diagram.code);
    if (change) doc.transact(() => applyChange(text, change), SERVER);

    const state = Y.encodeStateAsUpdate(doc);
    if (rebuilt || change) {
      // Stored before anyone can sync with it: a document that clients have
      // seen must be one the server finds again after a restart.
      const kept = await store.saveState(diagramId, {
        bytes: Buffer.from(state),
        epoch,
      });
      if (!kept) {
        doc.destroy();
        return null;
      }
    }
    return new Room(diagram, doc, state, epoch, store, settings, hooks);
  }

  private constructor(
    diagram: Diagram,
    doc: Y.Doc,
    state: Uint8Array,
    epoch: number,
    private readonly store: LiveDiagramStore,
    private readonly settings: RoomSettings,
    private readonly hooks: RoomHooks,
  ) {
    this.diagramId = diagram.id;
    this.ownerId = diagram.ownerId;
    this.doc = doc;
    this.text = doc.getText(COLLAB_TEXT);
    this.savedText = diagram.code;
    this.savedState = state;
    this.version = diagram.version;
    this.meta = {
      title: diagram.title,
      theme: diagram.theme,
      layout: diagram.layout,
      version: diagram.version,
      savedHash: textHash(diagram.code),
      savedAt: diagram.updatedAt.toISOString(),
      epoch,
    };

    this.awareness = new awarenessProtocol.Awareness(doc);
    // The server is not somebody who is "present".
    this.awareness.setLocalState(null);

    this.doc.on('update', this.onDocumentUpdate);
    this.text.observe(this.onTextChange);
    this.awareness.on('update', this.onAwarenessUpdate);
  }

  get epoch(): number {
    return this.meta.epoch;
  }

  get ended(): boolean {
    return this.over;
  }

  get size(): number {
    return this.connections.size;
  }

  /** Everyone connected right now. */
  get people(): Connection[] {
    return [...this.connections];
  }

  // --- Connections -------------------------------------------------------------------
  /** Adds a connection whose identity and role have been established. */
  join(connection: Connection): void {
    if (this.over) {
      connection.close(COLLAB_CLOSE.gone, 'Diagram is gone');
      return;
    }
    this.connections.add(connection);
    const { socket } = connection;
    socket.on('message', (data, isBinary) => {
      if (!isBinary) {
        this.expel(connection, CLOSE_MALFORMED, 'Binary messages only');
        return;
      }
      this.receive(connection, toBytes(data));
    });
    socket.on('pong', () => {
      connection.alive = true;
    });
    socket.on('close', () => this.detach(connection));
    socket.on('error', () => socket.terminate());

    connection.send(metaMessage(this.meta));
    connection.send(syncStep1Message(this.doc));
    const present = [...this.awareness.getStates().keys()];
    if (present.length > 0) {
      connection.send(awarenessMessage(this.awareness, present));
    }
  }

  /** Closes one connection, for a reason the client can act on. */
  expel(connection: Connection, code: number, reason: string): void {
    connection.close(code, reason);
    this.detach(connection);
  }

  private detach(connection: Connection): void {
    if (!this.connections.delete(connection)) return;
    const id = connection.presenceId;
    connection.presenceId = null;
    if (id !== null) {
      this.presenceOwners.delete(id);
      if (!this.over) {
        awarenessProtocol.removeAwarenessStates(
          this.awareness,
          [id],
          connection,
        );
      }
    }
    this.hooks.left(connection);
    if (!this.over && this.connections.size === 0) {
      // Nothing typed should wait for a timer once everybody has left.
      void this.flush();
      this.hooks.emptied(this);
    }
  }

  // --- Messages ----------------------------------------------------------------------
  private receive(connection: Connection, data: Uint8Array): void {
    if (this.over || !this.connections.has(connection)) return;
    if (!connection.spend(data.byteLength)) {
      this.expel(connection, COLLAB_CLOSE.overloaded, 'Too many messages');
      return;
    }
    try {
      const decoder = decoding.createDecoder(data);
      switch (decoding.readVarUint(decoder)) {
        case MESSAGE_SYNC:
          this.receiveSync(connection, decoder);
          break;
        case MESSAGE_AWARENESS:
          this.receiveAwareness(
            connection,
            decoding.readVarUint8Array(decoder),
          );
          break;
        case MESSAGE_QUERY_AWARENESS:
          connection.send(
            awarenessMessage(this.awareness, [
              ...this.awareness.getStates().keys(),
            ]),
          );
          break;
        default:
          // Nothing this server understands: ignored.
          break;
      }
    } catch (error) {
      this.logger.warn(
        `Closed a live connection after a malformed message: ${describe(error)}`,
      );
      this.expel(connection, CLOSE_MALFORMED, 'Malformed message');
    }
  }

  private receiveSync(connection: Connection, decoder: decoding.Decoder): void {
    switch (decoding.readVarUint(decoder)) {
      case syncProtocol.messageYjsSyncStep1: {
        // "This is what I have": answer with everything they are missing.
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        syncProtocol.readSyncStep1(decoder, encoder, this.doc);
        connection.send(encoding.toUint8Array(encoder));
        break;
      }
      case syncProtocol.messageYjsSyncStep2:
      case syncProtocol.messageYjsUpdate: {
        const update = decoding.readVarUint8Array(decoder);
        // Viewers can read along; whatever they send changes nothing.
        if (connection.canEdit) Y.applyUpdate(this.doc, update, connection);
        break;
      }
      default:
        throw new Error('Unknown sync message');
    }
  }

  /**
   * Presence is believed only as far as it can be checked: a connection
   * speaks for its own tab, as the person the server knows it to be, and can
   * say nothing beyond where its cursor and mouse are and what it has
   * selected.
   */
  private receiveAwareness(connection: Connection, update: Uint8Array): void {
    const accepted: AwarenessEntry[] = [];
    for (const entry of decodeAwarenessUpdate(update)) {
      if (!this.speaksFor(connection, entry)) continue;
      accepted.push({
        clientId: entry.clientId,
        clock: entry.clock,
        state: saysLeft(entry) ? null : this.presence(connection, entry),
      });
    }
    if (accepted.length > 0) {
      awarenessProtocol.applyAwarenessUpdate(
        this.awareness,
        encodeAwarenessEntries(accepted),
        connection,
      );
    }
  }

  /**
   * A connection speaks for one client id: the first it introduces itself
   * with. Whatever else it sends is about other people — the standard Yjs
   * client echoes every presence change it hears of back to the server —
   * and those speak for themselves.
   *
   * (An echo must in particular never claim an id: the echo of "Ada has
   * left" would otherwise take Ada's id, and she could not come back.)
   */
  private speaksFor(connection: Connection, entry: RawAwarenessEntry): boolean {
    if (connection.presenceId === entry.clientId) return true;
    if (connection.presenceId !== null || saysLeft(entry)) return false;
    const owner = this.presenceOwners.get(entry.clientId);
    if (owner) {
      // Somebody else's id stays theirs. The same person's is the same
      // tab, back on a new connection before the old one was found dead.
      if (owner.userId !== connection.userId) return false;
      owner.presenceId = null;
    }
    this.presenceOwners.set(entry.clientId, connection);
    connection.presenceId = entry.clientId;
    return true;
  }

  private presence(
    connection: Connection,
    entry: RawAwarenessEntry,
  ): Record<string, unknown> {
    const state: Record<string, unknown> = { user: connection.user };
    const claimed = JSON.parse(entry.json) as {
      cursor?: unknown;
      canvas?: unknown;
      pointer?: unknown;
    } | null;
    // Where somebody's mouse is says nothing about the diagram: anyone may
    // show it, viewers too.
    const pointer = cleanPointer(claimed?.pointer);
    if (pointer) state.pointer = pointer;
    // A cursor or a selection only means something from somebody who can edit.
    if (!connection.canEdit) return state;
    const cursor = cleanCursor(claimed?.cursor);
    if (cursor) state.cursor = cursor;
    const canvas = cleanCanvasSelection(claimed?.canvas);
    if (canvas) state.canvas = canvas;
    return state;
  }

  // --- What happens in the document --------------------------------------------------
  private readonly onDocumentUpdate = (
    update: Uint8Array,
    origin: unknown,
  ): void => {
    const message = updateMessage(update);
    for (const connection of this.connections) {
      // Whoever sent it has it already.
      if (connection !== origin) connection.send(message);
    }
  };

  private readonly onAwarenessUpdate = (change: AwarenessChange): void => {
    const changed = [...change.added, ...change.updated, ...change.removed];
    if (changed.length === 0) return;
    // To everyone, the sender included: hearing its own presence back is how
    // a client knows the connection is alive.
    const message = awarenessMessage(this.awareness, changed);
    for (const connection of this.connections) connection.send(message);
  };

  private readonly onTextChange = (
    event: Y.YTextEvent,
    transaction: Y.Transaction,
  ): void => {
    const origin: unknown = transaction.origin;
    if (origin instanceof Connection) {
      this.recentEditors.add(origin.userId);
      this.enforceLimits(event);
    }
    this.scheduleSave();
  };

  /**
   * The same rules the REST API applies to a diagram's source, applied to
   * what was just typed or pasted: no NUL characters (the database cannot
   * store them), and at most 1 MB. What breaks them is taken out again, as
   * an edit of the server's — everybody, the author included, sees it go.
   */
  private enforceLimits(event: Y.YTextEvent): void {
    const tooLarge = this.isTooLarge();
    const remove: Array<[index: number, length: number]> = [];
    let position = 0;
    for (const operation of event.delta) {
      if (typeof operation.retain === 'number') {
        position += operation.retain;
      } else if (operation.insert !== undefined) {
        const inserted =
          typeof operation.insert === 'string' ? operation.insert : null;
        const length = inserted === null ? 1 : inserted.length;
        if (tooLarge || inserted === null) {
          // Too much — or not text at all, which a diagram's source never is.
          remove.push([position, length]);
        } else {
          for (let index = 0; index < inserted.length; index++) {
            if (inserted.charCodeAt(index) === 0) {
              remove.push([position + index, 1]);
            }
          }
        }
        position += length;
      }
      // Deletions take up no room in the new text.
    }
    if (remove.length === 0) return;
    this.doc.transact(() => {
      // Back to front, so that earlier positions stay valid.
      for (const [index, length] of remove.reverse()) {
        this.text.delete(index, length);
      }
    }, SERVER);
  }

  private isTooLarge(): boolean {
    const units = this.text.length;
    // Cheap bounds first: a UTF-16 unit is one to three UTF-8 bytes.
    if (units * 3 <= MAX_DIAGRAM_BYTES) return false;
    if (units > MAX_DIAGRAM_BYTES) return true;
    return !isWithinDiagramLimit(this.text.toString());
  }

  // --- Keeping the database in step ----------------------------------------------------
  /** Saves what has been typed, if anything. Never rejects. */
  flush(): Promise<void> {
    return this.inTurn(() => this.save(0));
  }

  /** Brings the room up to date with the stored diagram. Never rejects. */
  refresh(): Promise<void> {
    return this.inTurn(() => this.pull());
  }

  private inTurn(task: () => Promise<void>): Promise<void> {
    const run = this.queue.then(task).catch((error: unknown) => {
      this.logger.error(
        `Live collaboration on diagram ${this.diagramId} failed: ${describe(error)}`,
      );
    });
    this.queue = run;
    return run;
  }

  private scheduleSave(): void {
    if (this.over) return;
    this.pending = true;
    const now = Date.now();
    this.unsavedSince ??= now;
    const latest = this.unsavedSince + this.settings.saveMaxWaitMs;
    this.setSaveTimer(
      Math.max(0, Math.min(this.settings.saveDelayMs, latest - now)),
    );
  }

  private setSaveTimer(delayMs: number): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush(), delayMs);
    // A pending save must not keep a stopping process alive: shutting down
    // saves explicitly.
    this.saveTimer.unref();
  }

  private async save(attempt: number): Promise<void> {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (this.over) return;

    const code = this.text.toString();
    if (code === this.savedText) {
      // Typed and taken back: nothing changed, nobody to credit.
      this.unsavedSince = null;
      this.pending = false;
      this.recentEditors.clear();
      return;
    }

    let state = Y.encodeStateAsUpdate(this.doc);
    let epoch = this.epoch;
    const rebuild = state.byteLength > MAX_STATE_BYTES;
    if (rebuild) {
      // The document has grown out of all proportion to its text. Keep the
      // text, drop the rest: a new document, under a new epoch.
      const fresh = new Y.Doc();
      fresh.getText(COLLAB_TEXT).insert(0, code);
      state = Y.encodeStateAsUpdate(fresh);
      fresh.destroy();
      epoch += 1;
    }

    const recent = [...this.recentEditors];
    this.recentEditors.clear();
    this.unsavedSince = null;

    let outcome: LiveSaveOutcome;
    try {
      outcome = await this.store.saveEdit(this.diagramId, {
        code,
        baseVersion: this.version,
        recentEditorIds: recent,
        togetherEditorIds: this.togetherEditors,
        state: { bytes: Buffer.from(state), epoch },
      });
    } catch (error) {
      for (const id of recent) this.recentEditors.add(id);
      this.logger.error(
        `Could not save live edits to diagram ${this.diagramId}: ${describe(error)}`,
      );
      if (!this.over) this.setSaveTimer(SAVE_RETRY_MS);
      return;
    }
    if (this.over) return;

    if (outcome.kind === 'gone') {
      this.end(COLLAB_CLOSE.gone, 'Diagram is gone');
      return;
    }
    if (outcome.kind === 'conflict') {
      // Changed through the API since the room last looked (rule 1): merge
      // that change first, then save on top of it.
      for (const id of recent) this.recentEditors.add(id);
      await this.pull();
      if (this.over) return;
      if (attempt + 1 < MAX_MERGE_ATTEMPTS) return this.save(attempt + 1);
      this.setSaveTimer(SAVE_RETRY_MS);
      return;
    }

    this.savedText = code;
    this.savedState = state;
    this.version = outcome.version;
    this.togetherEditors = outcome.creditedEditorIds;
    this.setMeta({
      version: outcome.version,
      savedHash: textHash(code),
      savedAt: outcome.updatedAt.toISOString(),
    });

    if (rebuild) {
      // Everyone reconnects to the new document. (Keystrokes of the last
      // few milliseconds may be lost — in a document that was being abused.)
      this.end(COLLAB_CLOSE.reset, 'Document was rebuilt');
      return;
    }
    // Typed while the save was on its way: that is the next save.
    if (this.text.toString() !== code) this.scheduleSave();
    else this.pending = false;
  }

  private async pull(): Promise<void> {
    if (this.over) return;
    const diagram = await this.store.find(this.diagramId);
    if (this.over) return;
    if (!diagram) {
      this.end(COLLAB_CLOSE.gone, 'Diagram is gone');
      return;
    }

    if (diagram.version > this.version) {
      // Rule 2: replay the stored change as an edit made on top of the last
      // saved state, and let Yjs merge it with whatever was typed since.
      const base = new Y.Doc();
      Y.applyUpdate(base, this.savedState);
      const baseText = base.getText(COLLAB_TEXT);
      const change = textChange(baseText.toString(), diagram.code);
      if (change) base.transact(() => applyChange(baseText, change));
      const merged = Y.encodeStateAsUpdate(base);
      base.destroy();

      Y.applyUpdate(this.doc, merged, SERVER);
      this.savedText = diagram.code;
      this.savedState = merged;
      this.version = diagram.version;
      // The stored state follows the stored text. If this write is lost,
      // the next time the room is opened the difference is replayed again.
      await this.store.saveState(this.diagramId, {
        bytes: Buffer.from(merged),
        epoch: this.epoch,
      });
      if (this.over) return;
    }

    this.setMeta({
      title: diagram.title,
      theme: diagram.theme,
      layout: diagram.layout,
      version: this.version,
      savedHash: textHash(this.savedText),
      savedAt: diagram.updatedAt.toISOString(),
    });
    if (this.text.toString() !== this.savedText) this.scheduleSave();
  }

  /** How many times the comments changed while the room was open. */
  private commentsRevision = 0;

  /** Somebody added, changed or resolved a comment: tell everyone. */
  commentsChanged(): void {
    this.commentsRevision += 1;
    const message = commentsMessage(this.commentsRevision);
    for (const connection of this.connections) connection.send(message);
  }

  private setMeta(patch: Partial<CollabMeta>): void {
    const next = { ...this.meta, ...patch };
    const changed = (Object.keys(next) as Array<keyof CollabMeta>).some(
      (key) => next[key] !== this.meta[key],
    );
    this.meta = next;
    if (!changed) return;
    const message = metaMessage(next);
    for (const connection of this.connections) connection.send(message);
  }

  // --- The end -----------------------------------------------------------------------
  /**
   * Ends the room: everyone is disconnected with `code`, and what was not
   * saved is dropped. (Callers that want it saved `flush()` first.)
   */
  end(code: number, reason: string): void {
    if (this.over) return;
    this.over = true;
    clearTimeout(this.saveTimer);
    for (const connection of [...this.connections]) {
      this.expel(connection, code, reason);
    }
    this.doc.off('update', this.onDocumentUpdate);
    this.text.unobserve(this.onTextChange);
    // Also stops the awareness timer.
    this.awareness.destroy();
    this.doc.destroy();
    this.hooks.ended(this);
  }

  /** Whether everything typed has reached the database. */
  get isSaved(): boolean {
    return this.over || this.text.toString() === this.savedText;
  }

  /**
   * Whether a save may be due. Unlike `isSaved` this costs nothing to ask,
   * so it can be asked of every room; it errs on the side of "yes".
   */
  get hasPendingSave(): boolean {
    return !this.over && this.pending;
  }
}

function toBytes(data: RawData): Uint8Array {
  if (Array.isArray(data)) return toBytes(Buffer.concat(data));
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}
