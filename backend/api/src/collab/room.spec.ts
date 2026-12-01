import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import {
  COLLAB_CLOSE,
  COLLAB_MESSAGE_META,
  COLLAB_TEXT,
  type CollabMeta,
  type CollabUser,
  MAX_DIAGRAM_BYTES,
  presenceColor,
  textHash,
} from '@freagram/shared';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import * as Y from 'yjs';
import type { Diagram } from '../database/entities';
import type {
  LiveDiagramStore,
  LiveEdit,
  LiveSaveOutcome,
  StoredCollabState,
} from '../diagrams/live-diagram.store';
import { Connection } from './connection';
import {
  MESSAGE_AWARENESS,
  MESSAGE_SYNC,
  encodeAwarenessEntries,
  syncStep1Message,
  updateMessage,
} from './protocol';
import { MAX_STATE_BYTES, Room, type RoomHooks } from './room';

const DIAGRAM_ID = '6f1f3c4e-2a0b-4c57-9d53-0a51d8a7b001';
const ADA = 'aaaaaaaa-0000-4000-8000-000000000001';
const GRACE = 'aaaaaaaa-0000-4000-8000-000000000002';
const SAVE_DELAY_MS = 20;

/** The database, as far as a room can tell. */
class FakeStore {
  diagram: Diagram | null;
  state: StoredCollabState | null = null;
  saves: LiveEdit[] = [];
  stateSaves = 0;
  failing = false;
  /** Something to do just before the next save reaches the database. */
  beforeSave: (() => void) | null = null;

  constructor(code: string) {
    this.diagram = {
      id: DIAGRAM_ID,
      ownerId: ADA,
      title: 'Checkout',
      code,
      theme: 'default',
      layout: 'dagre',
      version: 1,
      updatedAt: new Date('2026-11-30T10:00:00Z'),
    } as Diagram;
  }

  async find(): Promise<Diagram | null> {
    return this.diagram ? ({ ...this.diagram } as Diagram) : null;
  }

  async loadState(): Promise<StoredCollabState | null> {
    return this.state;
  }

  async saveEdit(_id: string, edit: LiveEdit): Promise<LiveSaveOutcome> {
    this.beforeSave?.();
    this.beforeSave = null;
    if (this.failing) throw new Error('database is down');
    if (!this.diagram) return { kind: 'gone' };
    if (edit.baseVersion !== this.diagram.version) return { kind: 'conflict' };
    this.diagram = {
      ...this.diagram,
      code: edit.code,
      version: this.diagram.version + 1,
      updatedAt: new Date(),
    } as Diagram;
    this.state = edit.state;
    this.saves.push(edit);
    return {
      kind: 'saved',
      version: this.diagram.version,
      updatedAt: this.diagram.updatedAt,
      creditedEditorIds: [
        ...new Set([...edit.togetherEditorIds, ...edit.recentEditorIds]),
      ],
    };
  }

  async saveState(_id: string, state: StoredCollabState): Promise<boolean> {
    if (!this.diagram) return false;
    this.state = state;
    this.stateSaves++;
    return true;
  }

  /** A write through the REST API or MCP: straight to the database. */
  apiWrite(change: Partial<Diagram>): void {
    if (!this.diagram) throw new Error('no diagram');
    this.diagram = {
      ...this.diagram,
      ...change,
      version:
        change.code === undefined
          ? this.diagram.version
          : this.diagram.version + 1,
      updatedAt: new Date(),
    } as Diagram;
  }
}

/** The server's end of a WebSocket, without a network. */
class FakeSocket extends EventEmitter {
  readyState = 1;
  bufferedAmount = 0;
  closed: { code: number; reason: string } | null = null;
  onSend: (bytes: Uint8Array) => void = () => undefined;

  send(
    bytes: Uint8Array,
    _options: unknown,
    done?: (error?: Error) => void,
  ): void {
    this.onSend(bytes);
    done?.();
  }

  close(code: number, reason: string): void {
    if (this.readyState !== 1) return;
    this.readyState = 3;
    this.closed = { code, reason };
    this.emit('close');
  }

  terminate(): void {
    this.close(1006, '');
  }

  ping(): void {
    // Nobody to answer.
  }
}

/** A browser tab: its own copy of the document, talking to the room. */
class Peer {
  readonly doc = new Y.Doc();
  readonly text = this.doc.getText(COLLAB_TEXT);
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  readonly socket = new FakeSocket();
  readonly connection: Connection;
  meta: CollabMeta | null = null;
  metaMessages = 0;

  constructor(room: Room, user: Partial<CollabUser> & { id: string }) {
    this.connection = new Connection(
      this.socket as never,
      {
        name: 'Somebody',
        avatarUrl: null,
        ...presenceColor(user.id),
        canEdit: true,
        ...user,
      },
      `session-of-${user.id}`,
    );
    this.socket.onSend = (bytes) => this.receive(bytes);
    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin !== this) this.send(updateMessage(update));
    });
    room.join(this.connection);
    this.send(syncStep1Message(this.doc));
  }

  get closed() {
    return this.socket.closed;
  }

  send(bytes: Uint8Array, binary = true): void {
    if (this.socket.readyState === 1) {
      this.socket.emit('message', Buffer.from(bytes), binary);
    }
  }

  /** Announces presence the way the editor binding would. */
  announce(
    state: Record<string, unknown> | null,
    clientId = this.doc.clientID,
  ) {
    this.clock++;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      encodeAwarenessEntries([{ clientId, clock: this.clock, state }]),
    );
    this.send(encoding.toUint8Array(encoder));
  }
  private clock = 0;

  /** Everyone this tab believes to be present, by client id. */
  get present(): Map<number, Record<string, unknown>> {
    return new Map(this.awareness.getStates());
  }

  destroy(): void {
    this.awareness.destroy();
    this.doc.destroy();
  }

  private receive(bytes: Uint8Array): void {
    const decoder = decoding.createDecoder(bytes);
    const type = decoding.readVarUint(decoder);
    if (type === MESSAGE_SYNC) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.readSyncMessage(decoder, encoder, this.doc, this);
      if (encoding.length(encoder) > 1) {
        this.send(encoding.toUint8Array(encoder));
      }
    } else if (type === MESSAGE_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(
        this.awareness,
        decoding.readVarUint8Array(decoder),
        this,
      );
    } else if (type === COLLAB_MESSAGE_META) {
      this.meta = JSON.parse(decoding.readVarString(decoder)) as CollabMeta;
      this.metaMessages++;
    }
  }
}

describe('Room', () => {
  let store: FakeStore;
  let rooms: Room[];
  let peers: Peer[];
  let hooks: jest.Mocked<RoomHooks>;

  async function open(): Promise<Room> {
    const room = await Room.load(
      DIAGRAM_ID,
      store as unknown as LiveDiagramStore,
      { saveDelayMs: SAVE_DELAY_MS, saveMaxWaitMs: 5 * SAVE_DELAY_MS },
      hooks,
    );
    if (!room) throw new Error('The diagram should have opened');
    rooms.push(room);
    return room;
  }

  function join(room: Room, user: Partial<CollabUser> & { id: string }): Peer {
    const peer = new Peer(room, user);
    peers.push(peer);
    return peer;
  }

  beforeEach(() => {
    store = new FakeStore('flowchart TD\n  A --> B\n');
    rooms = [];
    peers = [];
    hooks = { left: jest.fn(), emptied: jest.fn(), ended: jest.fn() };
  });

  afterEach(() => {
    for (const room of rooms) room.end(1001, 'test is over');
    for (const peer of peers) peer.destroy();
    jest.restoreAllMocks();
  });

  describe('opening', () => {
    it('does not open a diagram that does not exist', async () => {
      store.diagram = null;
      const room = await Room.load(
        DIAGRAM_ID,
        store as unknown as LiveDiagramStore,
        { saveDelayMs: 1, saveMaxWaitMs: 1 },
        hooks,
      );
      expect(room).toBeNull();
    });

    it('gives a newcomer the stored text and how it stands', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });

      expect(ada.text.toString()).toBe('flowchart TD\n  A --> B\n');
      expect(ada.meta).toEqual({
        title: 'Checkout',
        theme: 'default',
        layout: 'dagre',
        version: 1,
        savedHash: textHash('flowchart TD\n  A --> B\n'),
        savedAt: '2026-11-30T10:00:00.000Z',
        epoch: 1,
      });
    });

    it('stores a newly built document before anyone can sync with it', async () => {
      await open();
      expect(store.stateSaves).toBe(1);
      expect(store.state?.epoch).toBe(1);
    });

    it('finds the same document again, so an old copy merges without doubling the text', async () => {
      const first = await open();
      const ada = join(first, { id: ADA });
      ada.text.insert(ada.text.length, '  B --> C\n');
      await first.flush();
      first.end(1001, 'idle');

      // Offline for a moment, Ada types on…
      ada.text.insert(ada.text.length, '  C --> D\n');

      const second = await open();
      expect(second.epoch).toBe(1);
      // …and the same tab reconnects, with the document it already holds.
      const again = new Peer(second, { id: ADA });
      peers.push(again);
      Y.applyUpdate(again.doc, Y.encodeStateAsUpdate(ada.doc));

      const grace = join(second, { id: GRACE });
      expect(grace.text.toString()).toBe(
        'flowchart TD\n  A --> B\n  B --> C\n  C --> D\n',
      );
    });

    it('takes up a change made to the stored text while nobody was editing live', async () => {
      const first = await open();
      const ada = join(first, { id: ADA });
      first.end(1001, 'idle');
      store.apiWrite({ code: 'flowchart TD\n  A --> B\n  B --> Z\n' });

      const second = await open();
      const again = new Peer(second, { id: ADA });
      peers.push(again);
      Y.applyUpdate(again.doc, Y.encodeStateAsUpdate(ada.doc));

      expect(again.text.toString()).toBe(
        'flowchart TD\n  A --> B\n  B --> Z\n',
      );
      expect(again.meta?.version).toBe(2);
    });

    it.each([
      ['unreadable', () => Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9])],
      ['far too large', () => Buffer.alloc(MAX_STATE_BYTES + 1)],
    ])(
      'starts a new document under a new epoch when the stored one is %s',
      async (_what, bytes) => {
        store.state = { bytes: bytes(), epoch: 4 };
        const room = await open();
        const ada = join(room, { id: ADA });

        expect(room.epoch).toBe(5);
        expect(ada.meta?.epoch).toBe(5);
        expect(ada.text.toString()).toBe('flowchart TD\n  A --> B\n');
        expect(store.state?.epoch).toBe(5);
      },
    );
  });

  describe('editing together', () => {
    it('passes what one person types to everyone else', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const grace = join(room, { id: GRACE });

      ada.text.insert(ada.text.length, '  B --> C\n');
      grace.text.insert(0, '%% reviewed\n');

      const expected = '%% reviewed\nflowchart TD\n  A --> B\n  B --> C\n';
      expect(ada.text.toString()).toBe(expected);
      expect(grace.text.toString()).toBe(expected);
    });

    it('lets a viewer read along, but not change anything', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const viewer = join(room, { id: GRACE, canEdit: false });

      ada.text.insert(ada.text.length, '  B --> C\n');
      expect(viewer.text.toString()).toBe(
        'flowchart TD\n  A --> B\n  B --> C\n',
      );

      viewer.text.insert(0, 'DEFACED ');
      viewer.text.delete(8, 5);
      await room.flush();

      expect(ada.text.toString()).toBe('flowchart TD\n  A --> B\n  B --> C\n');
      expect(store.diagram?.code).toBe('flowchart TD\n  A --> B\n  B --> C\n');
      expect(store.saves.at(-1)?.recentEditorIds).toEqual([ADA]);
    });

    it('takes NUL characters out again: the database cannot store them', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const grace = join(room, { id: GRACE });

      ada.text.insert(ada.text.length, '  B -\u0000-> C\u0000\n');

      expect(grace.text.toString()).toBe(
        'flowchart TD\n  A --> B\n  B --> C\n',
      );
      expect(ada.text.toString()).toBe('flowchart TD\n  A --> B\n  B --> C\n');
    });

    it('takes back a paste that would push the diagram over 1 MB', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const grace = join(room, { id: GRACE });

      ada.text.insert(ada.text.length, 'x'.repeat(MAX_DIAGRAM_BYTES - 100));
      expect(grace.text.length).toBe(MAX_DIAGRAM_BYTES - 100 + 23);

      // 200 more characters would be too many — even while deleting a few.
      ada.doc.transact(() => {
        ada.text.delete(0, 9);
        ada.text.insert(ada.text.length, 'y'.repeat(200));
      });

      expect(grace.text.toString().includes('y')).toBe(false);
      expect(ada.text.toString().includes('y')).toBe(false);
      // What was deleted in the same breath stays deleted.
      expect(grace.text.toString().startsWith(' TD\n')).toBe(true);
    });

    it('closes a connection that sends something malformed', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const room = await open();
      const ada = join(room, { id: ADA });
      const grace = join(room, { id: GRACE });

      grace.send(new Uint8Array([MESSAGE_SYNC, 2, 250, 250, 250, 1, 2, 3]));
      expect(grace.closed?.code).toBe(1007);

      // Text frames have no business here either.
      const other = join(room, { id: GRACE });
      other.send(new TextEncoder().encode('hello'), false);
      expect(other.closed?.code).toBe(1007);

      expect(ada.closed).toBeNull();
      expect(hooks.left).toHaveBeenCalledTimes(2);
    });

    it('cuts off a connection that floods it', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const query = new Uint8Array([3]);
      for (let index = 0; index < 5000 && !ada.closed; index++) ada.send(query);
      expect(ada.closed?.code).toBe(COLLAB_CLOSE.overloaded);
    });
  });

  describe('saving', () => {
    it('saves a moment after the last keystroke, and says so', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      ada.text.insert(ada.text.length, '  B --> C\n');
      expect(store.saves).toHaveLength(0);

      await sleep(SAVE_DELAY_MS * 4);

      expect(store.saves).toHaveLength(1);
      expect(store.diagram?.code).toBe('flowchart TD\n  A --> B\n  B --> C\n');
      expect(store.diagram?.version).toBe(2);
      expect(ada.meta).toMatchObject({
        version: 2,
        savedHash: textHash(ada.text.toString()),
      });
      expect(room.isSaved).toBe(true);
    });

    it('does not hold back a steady stream of keystrokes for ever', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      // A key every 10 ms never leaves a 20 ms pause…
      for (let index = 0; index < 30; index++) {
        ada.text.insert(ada.text.length, 'x');
        await sleep(SAVE_DELAY_MS / 2);
      }
      // …but nothing may stay unsaved for more than 100 ms.
      expect(store.saves.length).toBeGreaterThanOrEqual(2);
      await room.flush();
      expect(store.diagram?.code.endsWith('x'.repeat(30))).toBe(true);
    });

    it('saves at once when asked — as every read through the API does', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      ada.text.insert(ada.text.length, '  B --> C\n');

      await room.flush();

      expect(store.diagram?.code).toBe('flowchart TD\n  A --> B\n  B --> C\n');
    });

    it('knows, without looking at the text, whether a save may be due', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      expect(room.hasPendingSave).toBe(false);

      ada.text.insert(ada.text.length, '  B --> C\n');
      expect(room.hasPendingSave).toBe(true);
      await room.flush();
      expect(room.hasPendingSave).toBe(false);

      // Typed and taken back: due until it has been looked at, then not.
      ada.text.insert(0, 'x');
      ada.text.delete(0, 1);
      expect(room.hasPendingSave).toBe(true);
      await room.flush();
      expect(room.hasPendingSave).toBe(false);

      // A save that failed is still due.
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      store.failing = true;
      ada.text.insert(0, '%% later\n');
      await room.flush();
      expect(room.hasPendingSave).toBe(true);
      store.failing = false;
      await room.flush();
      expect(room.hasPendingSave).toBe(false);
    });

    it('writes nothing when what was typed was taken back', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      ada.text.insert(0, 'oops');
      ada.text.delete(0, 4);
      await room.flush();
      expect(store.saves).toHaveLength(0);
    });

    it('credits everyone who typed in the same stretch of editing', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const grace = join(room, { id: GRACE });

      ada.text.insert(ada.text.length, '  B --> C\n');
      await room.flush();
      grace.text.insert(grace.text.length, '  C --> D\n');
      await room.flush();
      ada.text.insert(ada.text.length, '  D --> E\n');
      await room.flush();

      expect(
        store.saves.map((save) => ({
          recent: save.recentEditorIds,
          together: save.togetherEditorIds,
        })),
      ).toEqual([
        { recent: [ADA], together: [] },
        { recent: [GRACE], together: [ADA] },
        { recent: [ADA], together: [ADA, GRACE] },
      ]);
    });

    it('stores the document together with the text', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      ada.text.insert(ada.text.length, '  B --> C\n');
      await room.flush();

      const stored = new Y.Doc();
      Y.applyUpdate(stored, store.state?.bytes as Uint8Array);
      expect(stored.getText(COLLAB_TEXT).toString()).toBe(store.diagram?.code);
      stored.destroy();
    });

    it('keeps what was typed and tries again when the database fails', async () => {
      const logged = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      const room = await open();
      const ada = join(room, { id: ADA });
      store.failing = true;
      ada.text.insert(ada.text.length, '  B --> SECRET\n');
      await room.flush();

      expect(room.isSaved).toBe(false);
      // The failure is logged — by name, without a word of the diagram.
      expect(logged).toHaveBeenCalledTimes(1);
      expect(String(logged.mock.calls[0][0])).toContain(DIAGRAM_ID);
      expect(JSON.stringify(logged.mock.calls)).not.toContain('SECRET');
      expect(ada.meta?.savedHash).toBe(textHash('flowchart TD\n  A --> B\n'));

      store.failing = false;
      await room.flush();
      expect(room.isSaved).toBe(true);
      expect(store.saves.at(-1)?.recentEditorIds).toEqual([ADA]);
      expect(ada.meta?.savedHash).toBe(textHash(ada.text.toString()));
    });

    it('rebuilds a document that has grown out of all proportion', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      // A megabyte of junk in a part of the document that is not its text.
      const junk = ada.doc.getMap('junk');
      for (let index = 0; index < 9; index++) {
        junk.set(`k${index}`, 'j'.repeat(1024 * 1024));
      }
      ada.text.insert(ada.text.length, '  B --> C\n');
      await room.flush();

      expect(store.diagram?.code).toBe('flowchart TD\n  A --> B\n  B --> C\n');
      expect(store.state?.epoch).toBe(2);
      expect(store.state?.bytes.byteLength).toBeLessThan(1024);
      // Everyone starts again from the new document.
      expect(ada.closed?.code).toBe(COLLAB_CLOSE.reset);
      expect(room.ended).toBe(true);
      expect(hooks.ended).toHaveBeenCalledWith(room);
    });
  });

  describe('a change made through the API', () => {
    it('appears in front of everyone who is connected', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const grace = join(room, { id: GRACE, canEdit: false });

      store.apiWrite({
        code: 'flowchart TD\n  A --> B\n  B --> Agent\n',
        title: 'Checkout v2',
        theme: 'forest',
      });
      await room.refresh();

      for (const peer of [ada, grace]) {
        expect(peer.text.toString()).toBe(
          'flowchart TD\n  A --> B\n  B --> Agent\n',
        );
        expect(peer.meta).toMatchObject({
          title: 'Checkout v2',
          theme: 'forest',
          version: 2,
          savedHash: textHash('flowchart TD\n  A --> B\n  B --> Agent\n'),
        });
      }
      // Nothing of it needs saving again.
      await room.flush();
      expect(store.saves).toHaveLength(0);
      expect(store.diagram?.version).toBe(2);
    });

    it('is applied as an edit, so cursors elsewhere stay where they were', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const position = Y.createRelativePositionFromTypeIndex(ada.text, 15);

      store.apiWrite({ code: '%% by an agent\nflowchart TD\n  A --> B\n' });
      await room.refresh();

      const absolute = Y.createAbsolutePositionFromRelativePosition(
        position,
        ada.doc,
      );
      expect(absolute?.index).toBe(15 + '%% by an agent\n'.length);
    });

    it('is merged with what was typed in the same moment, losing neither', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });

      ada.text.insert(ada.text.length, '  B --> Typed\n');
      // An agent, working from the stored version, adds a line at the top
      // just before the keystrokes are saved.
      store.beforeSave = () =>
        store.apiWrite({ code: '%% by an agent\nflowchart TD\n  A --> B\n' });
      await room.flush();

      const merged = '%% by an agent\nflowchart TD\n  A --> B\n  B --> Typed\n';
      expect(ada.text.toString()).toBe(merged);
      expect(store.diagram?.code).toBe(merged);
      // The agent's write is version 2; the keystrokes on top of it, 3.
      expect(store.diagram?.version).toBe(3);
      expect(ada.meta).toMatchObject({
        version: 3,
        savedHash: textHash(merged),
      });
      expect(store.saves).toHaveLength(1);
      expect(store.saves[0].recentEditorIds).toEqual([ADA]);
    });

    it('never overwrites a stored change it has not seen', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      store.apiWrite({ code: 'sequenceDiagram\n  A->>B: hi\n' });
      // No notification arrives; Ada types on the old text.
      ada.text.insert(ada.text.length, '  B --> C\n');
      await room.flush();

      // The agent's rewrite and Ada's line are both there.
      expect(store.diagram?.code).toContain('sequenceDiagram');
      expect(store.diagram?.code).toContain('  B --> C\n');
      expect(ada.text.toString()).toBe(store.diagram?.code);
    });

    it('only changes how the diagram is described when the text is the same', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const before = ada.metaMessages;

      store.apiWrite({ title: 'Renamed' });
      await room.refresh();
      expect(ada.meta?.title).toBe('Renamed');
      expect(ada.meta?.version).toBe(1);
      expect(ada.metaMessages).toBe(before + 1);

      // Nothing new: nothing is sent.
      await room.refresh();
      expect(ada.metaMessages).toBe(before + 1);
    });

    it('ends the room when the diagram is gone', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      store.diagram = null;
      await room.refresh();

      expect(ada.closed?.code).toBe(COLLAB_CLOSE.gone);
      expect(room.ended).toBe(true);
    });

    it('ends the room when there is nothing left to save to', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      ada.text.insert(0, '%% late\n');
      store.diagram = null;
      await room.flush();
      expect(ada.closed?.code).toBe(COLLAB_CLOSE.gone);
    });
  });

  describe('presence', () => {
    it('shows people as who the server knows them to be', async () => {
      const room = await open();
      const ada = join(room, { id: ADA, name: 'Ada Lovelace' });
      const grace = join(room, { id: GRACE, name: 'Grace Hopper' });

      grace.announce({
        user: { id: ADA, name: 'Ada Lovelace', canEdit: true, color: 'red' },
        admin: true,
        note: 'x'.repeat(10_000),
      });

      expect(ada.present.get(grace.doc.clientID)).toEqual({
        user: {
          id: GRACE,
          name: 'Grace Hopper',
          avatarUrl: null,
          ...presenceColor(GRACE),
          canEdit: true,
        },
      });
    });

    it('passes a cursor on, cleaned of everything that is not a cursor', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const grace = join(room, { id: GRACE });
      // Exactly what the editor binding publishes.
      const anchor = JSON.parse(
        JSON.stringify(Y.createRelativePositionFromTypeIndex(grace.text, 3)),
      );

      grace.announce({
        cursor: { anchor: { ...anchor, extra: 'x' }, head: anchor, more: 1 },
      });
      expect(ada.present.get(grace.doc.clientID)?.cursor).toEqual({
        anchor,
        head: anchor,
      });

      grace.announce({ cursor: { anchor: 'nonsense', head: anchor } });
      expect(ada.present.get(grace.doc.clientID)?.cursor).toBeUndefined();
    });

    it('shows a viewer as present, but without a cursor', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const viewer = join(room, { id: GRACE, canEdit: false });
      const anchor = JSON.parse(
        JSON.stringify(Y.createRelativePositionFromTypeIndex(viewer.text, 3)),
      );

      viewer.announce({ cursor: { anchor, head: anchor } });

      const seen = ada.present.get(viewer.doc.clientID);
      expect((seen?.user as CollabUser).canEdit).toBe(false);
      expect(seen?.cursor).toBeUndefined();
    });

    it('does not let one person speak for, or remove, another', async () => {
      const room = await open();
      const ada = join(room, { id: ADA, name: 'Ada Lovelace' });
      const grace = join(room, { id: GRACE, name: 'Grace Hopper' });
      const watcher = join(room, { id: ADA });
      ada.announce({});

      // Grace tries to replace Ada's presence, then to remove it.
      grace.announce({ user: { name: 'Mallory' } }, ada.doc.clientID);
      grace.announce({ user: { name: 'Mallory' } }, ada.doc.clientID);
      expect(
        (watcher.present.get(ada.doc.clientID)?.user as CollabUser).name,
      ).toBe('Ada Lovelace');

      grace.announce(null, ada.doc.clientID);
      grace.announce(null, ada.doc.clientID);
      expect(watcher.present.has(ada.doc.clientID)).toBe(true);
    });

    it('lets somebody come back after others echoed that they had left', async () => {
      // Regression. The standard Yjs client sends every presence change it
      // hears of back to the server — "Ada has left" included.
      const room = await open();
      const grace = join(room, { id: GRACE, name: 'Grace Hopper' });
      grace.announce({});
      const ada = join(room, { id: ADA, name: 'Ada Lovelace' });
      ada.announce({});
      expect(grace.present.has(ada.doc.clientID)).toBe(true);

      ada.socket.close(1006, '');
      expect(grace.present.has(ada.doc.clientID)).toBe(false);
      grace.announce(null, ada.doc.clientID);

      // Ada's tab reconnects, holding the same document as before.
      const back = new Peer(room, { id: ADA, name: 'Ada Lovelace' });
      peers.push(back);
      back.announce({}, ada.doc.clientID);
      back.announce({}, ada.doc.clientID);

      expect(
        (grace.present.get(ada.doc.clientID)?.user as CollabUser).name,
      ).toBe('Ada Lovelace');
    });

    it('lets a connection speak for itself only: echoes about others are not heard', async () => {
      const room = await open();
      const watcher = join(room, { id: ADA });
      const grace = join(room, { id: GRACE, name: 'Grace Hopper' });
      grace.announce({});

      // An id nobody holds, announced by somebody who already has their own.
      grace.announce({ user: { name: 'A ghost' } }, 424242);
      grace.announce({ user: { name: 'A ghost' } }, 424242);
      expect(watcher.present.has(424242)).toBe(false);
      expect(
        [...watcher.present.keys()].filter((id) => id !== watcher.doc.clientID),
      ).toEqual([grace.doc.clientID]);

      // Nor does a connection that has not introduced itself get to say
      // who has left.
      const silent = join(room, { id: GRACE });
      silent.announce(null, grace.doc.clientID);
      silent.announce(null, grace.doc.clientID);
      expect(watcher.present.has(grace.doc.clientID)).toBe(true);
    });

    it('closes a connection whose own presence is not even JSON', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const room = await open();
      const grace = join(room, { id: GRACE });
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
      const update = encoding.createEncoder();
      encoding.writeVarUint(update, 1);
      encoding.writeVarUint(update, grace.doc.clientID);
      encoding.writeVarUint(update, 1);
      encoding.writeVarString(update, '{not json');
      encoding.writeVarUint8Array(encoder, encoding.toUint8Array(update));

      grace.send(encoding.toUint8Array(encoder));

      expect(grace.closed?.code).toBe(1007);
    });

    it('lets the same person take their presence over on a new connection', async () => {
      const room = await open();
      const watcher = join(room, { id: GRACE });
      const before = join(room, { id: ADA, name: 'Ada Lovelace' });
      before.announce({});

      // The tab reconnects before the old connection is known to be dead.
      const after = new Peer(room, { id: ADA, name: 'Ada Lovelace' });
      peers.push(after);
      after.announce({}, before.doc.clientID);
      after.announce({}, before.doc.clientID);

      // When the old connection finally goes, Ada stays.
      before.socket.close(1006, '');
      expect(watcher.present.has(before.doc.clientID)).toBe(true);

      after.socket.close(1000, '');
      expect(watcher.present.has(before.doc.clientID)).toBe(false);
    });

    it('removes people when their connection closes, and tells who is there', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      ada.announce({});

      const grace = join(room, { id: GRACE });
      expect(grace.present.has(ada.doc.clientID)).toBe(true);

      ada.socket.close(1000, '');
      expect(grace.present.has(ada.doc.clientID)).toBe(false);
      expect(hooks.left).toHaveBeenCalledWith(ada.connection);
    });

    it('lets its own presence echo back, which is how a client knows it is connected', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      let heard = 0;
      const previous = ada.socket.onSend;
      ada.socket.onSend = (bytes) => {
        if (bytes[0] === MESSAGE_AWARENESS) heard++;
        previous(bytes);
      };
      ada.announce({});
      expect(heard).toBe(1);
    });
  });

  describe('the end', () => {
    it('saves what is left when the last person leaves', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      ada.text.insert(ada.text.length, '  B --> C\n');
      ada.socket.close(1000, '');

      expect(hooks.emptied).toHaveBeenCalledWith(room);
      await room.flush();
      expect(store.diagram?.code).toBe('flowchart TD\n  A --> B\n  B --> C\n');
    });

    it('disconnects everyone with the reason it ended for', async () => {
      const room = await open();
      const ada = join(room, { id: ADA });
      const grace = join(room, { id: GRACE });

      room.end(COLLAB_CLOSE.gone, 'Diagram is gone');

      expect(ada.closed).toEqual({
        code: COLLAB_CLOSE.gone,
        reason: 'Diagram is gone',
      });
      expect(grace.closed?.code).toBe(COLLAB_CLOSE.gone);
      expect(hooks.left).toHaveBeenCalledTimes(2);
      expect(hooks.ended).toHaveBeenCalledTimes(1);
      // Nobody "left" an empty room: it simply ended.
      expect(hooks.emptied).not.toHaveBeenCalled();
    });

    it('turns away whoever arrives after the end', async () => {
      const room = await open();
      room.end(COLLAB_CLOSE.gone, 'Diagram is gone');
      const late = join(room, { id: ADA });
      expect(late.closed?.code).toBe(COLLAB_CLOSE.gone);
    });
  });
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
