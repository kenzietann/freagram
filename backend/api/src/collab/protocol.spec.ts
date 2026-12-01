import * as Y from 'yjs';
import {
  cleanCursor,
  decodeAwarenessUpdate,
  encodeAwarenessEntries,
  saysLeft,
} from './protocol';

describe('collaboration protocol helpers', () => {
  describe('awareness updates', () => {
    it('come apart into entries whose state is still text', () => {
      const entries = [
        { clientId: 12, clock: 3, state: { user: { name: 'Ada' } } },
        { clientId: 4_000_000_000, clock: 0, state: null },
      ];
      const decoded = decodeAwarenessUpdate(encodeAwarenessEntries(entries));
      expect(decoded).toEqual([
        { clientId: 12, clock: 3, json: '{"user":{"name":"Ada"}}' },
        { clientId: 4_000_000_000, clock: 0, json: 'null' },
      ]);
      expect(decoded.map(saysLeft)).toEqual([false, true]);
    });

    it('are refused when cut short, or absurdly long', () => {
      expect(() => decodeAwarenessUpdate(new Uint8Array([1, 5]))).toThrow();
      expect(() =>
        decodeAwarenessUpdate(new Uint8Array([2, 7, 1, 2, 123, 125])),
      ).toThrow();
      const crowd = Array.from({ length: 257 }, (_, index) => ({
        clientId: index,
        clock: 1,
        state: {},
      }));
      expect(() =>
        decodeAwarenessUpdate(encodeAwarenessEntries(crowd)),
      ).toThrow(/Too many/);
    });
  });

  describe('cleanCursor', () => {
    const doc = new Y.Doc();
    const text = doc.getText('code');
    text.insert(0, 'flowchart TD');
    /** A cursor exactly as the editor binding publishes it. */
    const published = (index: number): unknown =>
      JSON.parse(
        JSON.stringify(Y.createRelativePositionFromTypeIndex(text, index)),
      );

    it('keeps a cursor as the editor binding publishes it', () => {
      const cursor = { anchor: published(3), head: published(9) };
      expect(cleanCursor(cursor)).toEqual(cursor);
      // The end of the text has no item to point at: still a position.
      const atEnd = { anchor: published(12), head: published(12) };
      expect(cleanCursor(atEnd)).toEqual(atEnd);
    });

    it('produces positions the other editors can resolve', () => {
      const cleaned = cleanCursor({ anchor: published(3), head: published(9) });
      const resolve = (position: unknown) =>
        Y.createAbsolutePositionFromRelativePosition(
          position as Y.RelativePosition,
          doc,
        )?.index;
      expect([resolve(cleaned?.anchor), resolve(cleaned?.head)]).toEqual([
        3, 9,
      ]);
    });

    it('spells out what is absent, as the editors on the other side expect', () => {
      // Yjs's own compact JSON form leaves empty fields out…
      const compact = Y.relativePositionToJSON(
        Y.createRelativePositionFromTypeIndex(text, 3),
      );
      expect(compact).not.toHaveProperty('type');
      // …the editors read them without checking: they have to be there.
      const cleaned = cleanCursor({ anchor: compact, head: compact });
      expect(cleaned?.anchor).toEqual(published(3));
      expect(cleaned?.anchor).toHaveProperty('type', null);
    });

    it('drops everything that is not part of a cursor', () => {
      const anchor = published(3) as Record<string, unknown>;
      expect(
        cleanCursor({
          anchor: { ...anchor, extra: 'x'.repeat(10_000) },
          head: anchor,
          more: true,
        }),
      ).toEqual({ anchor, head: anchor });
    });

    it.each([
      ['nothing', null],
      ['text', 'cursor'],
      ['a list', [1, 2]],
      ['half a cursor', { anchor: { item: { client: 1, clock: 2 } } }],
      [
        'a position that is no position',
        { anchor: 'x', head: { item: { client: 1, clock: 2 } } },
      ],
      [
        'an id with a negative clock',
        {
          anchor: { item: { client: 1, clock: -1 } },
          head: { item: { client: 1, clock: 2 } },
        },
      ],
      [
        'an id that is not made of numbers',
        {
          anchor: { item: { client: '1', clock: 2 } },
          head: { item: { client: 1, clock: 2 } },
        },
      ],
      [
        'a type name that is not text',
        { anchor: { tname: 5 }, head: { tname: 'code' } },
      ],
    ])('refuses %s', (_what, value) => {
      expect(cleanCursor(value)).toBeNull();
    });
  });
});
