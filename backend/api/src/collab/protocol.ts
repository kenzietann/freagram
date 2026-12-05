import {
  COLLAB_MESSAGE_COMMENTS,
  COLLAB_MESSAGE_META,
  type CollabMeta,
} from '@freagram/shared';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import type * as Y from 'yjs';

/**
 * The wire format is the one the `y-websocket` client speaks: every message
 * starts with its type, then the payload of the matching Yjs protocol.
 */
export const MESSAGE_SYNC = 0;
export const MESSAGE_AWARENESS = 1;
export const MESSAGE_QUERY_AWARENESS = 3;

/** "Here is what I have — send me what I am missing." */
export function syncStep1Message(doc: Y.Doc): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(encoder, doc);
  return encoding.toUint8Array(encoder);
}

export function updateMessage(update: Uint8Array): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeUpdate(encoder, update);
  return encoding.toUint8Array(encoder);
}

export function awarenessMessage(
  awareness: awarenessProtocol.Awareness,
  clientIds: number[],
): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(
    encoder,
    awarenessProtocol.encodeAwarenessUpdate(awareness, clientIds),
  );
  return encoding.toUint8Array(encoder);
}

/** How the stored diagram stands: only the server ever sends this. */
/** "The comments changed": a counter, so that a client can tell notes apart. */
export function commentsMessage(revision: number): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, COLLAB_MESSAGE_COMMENTS);
  encoding.writeVarUint(encoder, revision);
  return encoding.toUint8Array(encoder);
}

export function metaMessage(meta: CollabMeta): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, COLLAB_MESSAGE_META);
  encoding.writeVarString(encoder, JSON.stringify(meta));
  return encoding.toUint8Array(encoder);
}

/** One client's presence, as carried by an awareness update. */
export interface AwarenessEntry {
  clientId: number;
  clock: number;
  /** null: "this client has left". */
  state: unknown;
}

/**
 * The same, as it arrives: the state still as text. Most entries a server
 * receives are echoes it will not act on (see `Room.speaksFor`), and those
 * are not worth parsing.
 */
export interface RawAwarenessEntry {
  clientId: number;
  clock: number;
  json: string;
}

/** Nobody legitimately announces more clients than this in one message. */
const MAX_AWARENESS_ENTRIES = 256;
const LEFT = 'null';

/**
 * Takes an awareness update apart, so that each entry can be checked before
 * it is believed. Throws on anything malformed.
 */
export function decodeAwarenessUpdate(update: Uint8Array): RawAwarenessEntry[] {
  const decoder = decoding.createDecoder(update);
  const count = decoding.readVarUint(decoder);
  if (count > MAX_AWARENESS_ENTRIES) {
    throw new Error('Too many awareness entries');
  }
  const entries: RawAwarenessEntry[] = [];
  for (let index = 0; index < count; index++) {
    const clientId = decoding.readVarUint(decoder);
    const clock = decoding.readVarUint(decoder);
    entries.push({ clientId, clock, json: decoding.readVarString(decoder) });
  }
  return entries;
}

/** Whether the entry says "this client has left". */
export function saysLeft(entry: RawAwarenessEntry): boolean {
  return entry.json === LEFT;
}

export function encodeAwarenessEntries(entries: AwarenessEntry[]): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, entries.length);
  for (const entry of entries) {
    encoding.writeVarUint(encoder, entry.clientId);
    encoding.writeVarUint(encoder, entry.clock);
    encoding.writeVarString(encoder, JSON.stringify(entry.state));
  }
  return encoding.toUint8Array(encoder);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** A Yjs id (`{ client, clock }`), copied field by field. */
function cleanId(value: unknown): { client: number; clock: number } | null {
  if (!isRecord(value) || !isCount(value.client) || !isCount(value.clock)) {
    return null;
  }
  return { client: value.client, clock: value.clock };
}

/**
 * A Yjs relative position in its JSON form, with nothing else attached.
 *
 * All four fields are always written, absent ones as `null`: that is the
 * shape the editors publish (a serialised `RelativePosition`), and the shape
 * they expect when they resolve somebody else's cursor.
 */
function cleanRelativePosition(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const clean: Record<string, unknown> = {
    type: null,
    tname: null,
    item: null,
    assoc: 0,
  };
  if (value.type != null) {
    const type = cleanId(value.type);
    if (!type) return null;
    clean.type = type;
  }
  if (value.tname != null) {
    if (typeof value.tname !== 'string' || value.tname.length > 64) return null;
    clean.tname = value.tname;
  }
  if (value.item != null) {
    const item = cleanId(value.item);
    if (!item) return null;
    clean.item = item;
  }
  if (value.assoc != null) {
    if (typeof value.assoc !== 'number' || !Number.isFinite(value.assoc)) {
      return null;
    }
    clean.assoc = value.assoc;
  }
  return clean;
}

/**
 * A text cursor as the editor binding publishes it (`{ anchor, head }`),
 * rebuilt from the fields that are known — or null if it is anything else.
 */
export function cleanCursor(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const anchor = cleanRelativePosition(value.anchor);
  const head = cleanRelativePosition(value.head);
  return anchor && head ? { anchor, head } : null;
}

/** The most canvas elements one person is shown to have selected. */
const MOST_SELECTED = 50;

/**
 * What somebody has selected on the canvas (`[{ type, id }]`), rebuilt from
 * short strings only — or null if it is anything else, or nothing.
 */
export function cleanCanvasSelection(
  value: unknown,
): Array<{ type: string; id: string }> | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const clean: Array<{ type: string; id: string }> = [];
  for (const item of value.slice(0, MOST_SELECTED)) {
    if (
      !isRecord(item) ||
      typeof item.type !== 'string' ||
      typeof item.id !== 'string' ||
      item.type.length === 0 ||
      item.type.length > 32 ||
      item.id.length === 0 ||
      item.id.length > 256
    ) {
      return null;
    }
    clean.push({ type: item.type, id: item.id });
  }
  return clean;
}

/** Further from the drawing than this is not a place on it. */
const FARTHEST_POINTER = 1_000_000;

/** Where somebody's mouse is (`{ x, y }`), as numbers only — or null. */
export function cleanPointer(value: unknown): { x: number; y: number } | null {
  if (!isRecord(value)) return null;
  const { x, y } = value;
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    Math.abs(x) > FARTHEST_POINTER ||
    Math.abs(y) > FARTHEST_POINTER
  ) {
    return null;
  }
  return { x, y };
}
