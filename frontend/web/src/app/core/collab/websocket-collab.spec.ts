import {
  COLLAB_CLOSE,
  COLLAB_MESSAGE_COMMENTS,
  COLLAB_MESSAGE_META,
  type CollabMeta,
  type CollabUser,
  textHash,
} from '@freagram/shared';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import { Awareness, encodeAwarenessUpdate } from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import * as Y from 'yjs';
import { aCollabUser } from './testing';
import { WebSocketCollabSession } from './websocket-collab';

const URL = 'ws://freagram.test/ws/diagrams';
const CODE = 'flowchart TD\n  A --> B\n';

/** The browser's WebSocket, with the test at the other end. */
class FakeSocket {
  static opened: FakeSocket[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  binaryType = 'blob';
  readyState = 0;
  readonly sent: Uint8Array[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: ArrayBuffer }) => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.opened.push(this);
  }

  send(data: Uint8Array): void {
    this.sent.push(new Uint8Array(data));
  }

  /** The page closes the socket itself. */
  close(): void {
    this.readyState = 3;
  }

  // --- What the server does -------------------------------------------------------
  accepts(): void {
    this.readyState = 1;
    this.onopen?.();
  }

  sends(bytes: Uint8Array): void {
    this.onmessage?.({
      data: bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer,
    });
  }

  closes(code: number, reason = ''): void {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }

  /** The presence updates the page has sent, decoded. */
  get announcements(): Array<{
    clock: number;
    state: { user?: CollabUser } | null;
  }> {
    return this.sent
      .filter((message) => message[0] === 1)
      .map((message) => {
        const outer = decoding.createDecoder(message);
        decoding.readVarUint(outer);
        const update = decoding.createDecoder(
          decoding.readVarUint8Array(outer),
        );
        decoding.readVarUint(update); // how many clients: one
        decoding.readVarUint(update); // the client id
        return {
          clock: decoding.readVarUint(update),
          state: JSON.parse(decoding.readVarString(update)),
        };
      });
  }
}

function metaMessage(meta: Partial<CollabMeta> | string): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, COLLAB_MESSAGE_META);
  encoding.writeVarString(
    encoder,
    typeof meta === 'string'
      ? meta
      : JSON.stringify({
          title: 'Checkout flow',
          theme: 'default',
          layout: 'elk',
          version: 1,
          savedHash: textHash(CODE),
          savedAt: '2026-01-02T00:00:00.000Z',
          epoch: 1,
          ...meta,
        }),
  );
  return encoding.toUint8Array(encoder);
}

/** "Here is everything": the server's answer that completes a sync. */
function documentMessage(server: Y.Doc): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0);
  syncProtocol.writeSyncStep2(encoder, server);
  return encoding.toUint8Array(encoder);
}

describe('WebSocketCollabSession', () => {
  let session: WebSocketCollabSession;
  let server: Y.Doc;
  let renew: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
  const me = aCollabUser({ id: 'u1', name: 'Ada Lovelace' });

  const socket = () => {
    const latest = FakeSocket.opened.at(-1);
    if (!latest) throw new Error('No socket was opened');
    return latest;
  };
  /** The server lets the page in and hands over the document. */
  function connects(meta: Partial<CollabMeta> = {}) {
    socket().accepts();
    socket().sends(metaMessage(meta));
    socket().sends(documentMessage(server));
  }
  /** Long enough for the client's reconnect back-off. */
  const later = () => vi.advanceTimersByTimeAsync(3000);

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.opened = [];
    server = new Y.Doc();
    server.getText('code').insert(0, CODE);
    renew = vi.fn(async () => true);
    session = new WebSocketCollabSession(
      URL,
      'd1',
      me,
      renew,
      FakeSocket as unknown as typeof WebSocket,
    );
  });

  afterEach(() => {
    session.destroy();
    server.destroy();
    vi.useRealTimers();
  });

  it('connects to the diagram’s address and waits for the document', () => {
    expect(FakeSocket.opened).toHaveLength(1);
    expect(socket().url).toBe(`${URL}/d1`);
    expect(session.synced()).toBe(false);
    expect(session.connected()).toBe(false);
    expect(session.meta()).toBeNull();
  });

  it('is in sync once the server’s document has arrived', () => {
    connects({ version: 4 });

    expect(session.text.toString()).toBe(CODE);
    expect(session.synced()).toBe(true);
    expect(session.connected()).toBe(true);
    expect(session.meta()).toMatchObject({ version: 4, epoch: 1 });
    expect(session.ended()).toBeNull();
  });

  it('says who it is on every connection, so the others see it again', async () => {
    connects();
    const first = socket().announcements.at(-1);
    expect(first?.state?.user).toEqual(me);

    socket().closes(1006);
    await later();
    socket().accepts();

    const second = socket().announcements.at(-1);
    expect(second?.state?.user).toEqual(me);
    // A newer clock: without it the others would ignore the announcement.
    expect(second?.clock).toBeGreaterThan(first?.clock ?? Infinity);
  });

  it('tells the server about its own presence, not about anybody else’s', () => {
    connects();
    const sent = () => socket().announcements.length;
    const before = sent();

    // The server reports that somebody else arrived, moved and left.
    const other = new Y.Doc();
    const theirs = new Awareness(other);
    for (const state of [{ user: aCollabUser({ id: 'u2' }) }, { n: 1 }, null]) {
      theirs.setLocalState(state);
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 1);
      encoding.writeVarUint8Array(
        encoder,
        encodeAwarenessUpdate(
          theirs,
          [other.clientID],
          new Map(state ? [[other.clientID, state]] : []),
        ),
      );
      socket().sends(encoding.toUint8Array(encoder));
    }
    expect(session.people()).toEqual([]);
    // None of that is sent back.
    expect(sent()).toBe(before);

    // Its own cursor moving is.
    session.awareness.setLocalStateField('cursor', { anchor: 1, head: 1 });
    expect(sent()).toBe(before + 1);
    expect(socket().announcements.at(-1)?.state).toMatchObject({
      user: me,
      cursor: { anchor: 1, head: 1 },
    });
    theirs.destroy();
    other.destroy();
  });

  it('shows who else is here from what the server reports', () => {
    connects();
    const other = new Y.Doc();
    const theirs = new Awareness(other);
    const grace = aCollabUser({ id: 'u2', name: 'Grace Hopper' });
    theirs.setLocalState({ user: grace });
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 1);
    encoding.writeVarUint8Array(
      encoder,
      encodeAwarenessUpdate(theirs, [other.clientID]),
    );
    socket().sends(encoding.toUint8Array(encoder));

    expect(session.people()).toEqual([grace]);

    // Nobody can be vouched for while the connection is down…
    socket().closes(1006);
    expect(session.people()).toEqual([]);
    theirs.destroy();
    other.destroy();
  });

  it('shows the same people again after reconnecting, even if they have not moved since', async () => {
    connects();
    const other = new Y.Doc();
    const theirs = new Awareness(other);
    const grace = aCollabUser({ id: 'u2', name: 'Grace Hopper' });
    theirs.setLocalState({ user: grace });
    const stillHere = () => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 1);
      encoding.writeVarUint8Array(
        encoder,
        encodeAwarenessUpdate(theirs, [other.clientID]),
      );
      socket().sends(encoding.toUint8Array(encoder));
    };
    stillHere();
    socket().closes(1006);
    await later();

    // The server says exactly what it said before: Grace, nothing new.
    connects();
    stillHere();

    expect(session.people()).toEqual([grace]);
    theirs.destroy();
    other.destroy();
  });

  it('says goodbye when the page is left, so it disappears at once for the others', () => {
    connects();
    const open = socket();
    session.destroy();
    expect(open.announcements.at(-1)?.state).toBeNull();
  });

  it('sends what is typed, and takes in what the server sends', () => {
    connects();
    const before = socket().sent.length;

    session.text.insert(session.text.length, '  B --> C\n');
    expect(socket().sent.length).toBe(before + 1);
    expect(socket().sent.at(-1)?.[0]).toBe(0);

    server.getText('code').insert(0, '%% theirs\n');
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 0);
    syncProtocol.writeUpdate(encoder, Y.encodeStateAsUpdate(server));
    socket().sends(encoding.toUint8Array(encoder));

    expect(session.text.toString()).toBe(`%% theirs\n${CODE}  B --> C\n`);
  });

  it('follows what the server reports about the stored diagram', () => {
    connects();
    socket().sends(metaMessage({ title: 'Renamed', version: 2 }));
    expect(session.meta()).toMatchObject({ title: 'Renamed', version: 2 });

    // Something that is not a report at all changes nothing.
    socket().sends(metaMessage('{not json'));
    expect(session.meta()).toMatchObject({ title: 'Renamed', version: 2 });
  });

  it('counts the server’s notes that the comments changed', () => {
    connects();
    expect(session.commentsRevision()).toBe(0);
    const note = (revision: number) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, COLLAB_MESSAGE_COMMENTS);
      encoding.writeVarUint(encoder, revision);
      return encoding.toUint8Array(encoder);
    };
    socket().sends(note(1));
    expect(session.commentsRevision()).toBe(1);
    socket().sends(note(2));
    expect(session.commentsRevision()).toBe(2);
  });

  describe('when the connection is lost', () => {
    it('reconnects by itself, saying which document it holds', async () => {
      connects({ epoch: 3 });
      socket().closes(1006);
      expect(session.connected()).toBe(false);
      // Still holding the document, and still editable.
      expect(session.synced()).toBe(true);
      expect(session.ended()).toBeNull();

      await later();

      expect(FakeSocket.opened).toHaveLength(2);
      expect(socket().url).toBe(`${URL}/d1?epoch=3`);
      connects({ epoch: 3 });
      expect(session.connected()).toBe(true);
    });

    it('hands over what was typed while it was away', async () => {
      connects();
      socket().closes(1006);
      session.text.insert(session.text.length, '  typed offline\n');
      await later();
      socket().accepts();

      // The server asks what it is missing; the answer carries the typing.
      const ask = encoding.createEncoder();
      encoding.writeVarUint(ask, 0);
      syncProtocol.writeSyncStep1(ask, server);
      const before = socket().sent.length;
      socket().sends(encoding.toUint8Array(ask));

      const answer = socket().sent[before];
      const decoder = decoding.createDecoder(answer);
      decoding.readVarUint(decoder);
      syncProtocol.readSyncMessage(
        decoder,
        encoding.createEncoder(),
        server,
        'test',
      );
      expect(server.getText('code').toString()).toBe(
        `${CODE}  typed offline\n`,
      );
    });
  });

  describe('when the server shows it out', () => {
    it.each([
      ['the diagram is gone', COLLAB_CLOSE.gone, 'gone'],
      ['access was removed', COLLAB_CLOSE.forbidden, 'gone'],
      ['the document was rebuilt', COLLAB_CLOSE.reset, 'reset'],
      ['the server is full', COLLAB_CLOSE.overloaded, 'unavailable'],
      ['the role changed', COLLAB_CLOSE.accessChanged, 'access-changed'],
    ] as const)('ends for good when %s', async (_what, code, reason) => {
      connects();
      socket().closes(code);
      await later();

      expect(session.ended()).toBe(reason);
      expect(session.connected()).toBe(false);
      // No knocking again on a door that was closed on purpose.
      expect(FakeSocket.opened).toHaveLength(1);
      expect(renew).not.toHaveBeenCalled();
    });

    it('renews the sign-in session and comes back when that had expired', async () => {
      connects();
      socket().closes(COLLAB_CLOSE.unauthenticated);
      await later();

      expect(renew).toHaveBeenCalledTimes(1);
      expect(session.ended()).toBeNull();
      expect(FakeSocket.opened).toHaveLength(2);
      connects();
      expect(session.connected()).toBe(true);
    });

    it('gives up when the session cannot be renewed', async () => {
      renew.mockResolvedValue(false);
      connects();
      socket().closes(COLLAB_CLOSE.unauthenticated);
      await later();

      expect(session.ended()).toBe('unavailable');
      expect(FakeSocket.opened).toHaveLength(1);
    });

    it('does not renew for ever when renewing does not help', async () => {
      for (let attempt = 0; attempt < 6 && !session.ended(); attempt++) {
        socket().accepts();
        socket().closes(COLLAB_CLOSE.unauthenticated);
        await later();
      }
      expect(session.ended()).toBe('unavailable');
      expect(renew).toHaveBeenCalledTimes(3);
    });

    it('starts counting afresh once it got in again', async () => {
      for (let round = 0; round < 5; round++) {
        connects();
        socket().closes(COLLAB_CLOSE.unauthenticated);
        await later();
      }
      expect(session.ended()).toBeNull();
      expect(renew).toHaveBeenCalledTimes(5);
    });
  });

  it('closes the connection, and stays closed, when it is destroyed', async () => {
    connects();
    const open = socket();
    session.destroy();
    await later();

    expect(open.readyState).toBe(3);
    expect(FakeSocket.opened).toHaveLength(1);
    // Being destroyed twice (a page tearing down) is harmless.
    expect(() => session.destroy()).not.toThrow();
  });
});
