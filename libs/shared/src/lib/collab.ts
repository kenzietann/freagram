import type { DiagramLayout, DiagramTheme } from './diagram';

/** Where live collaboration connects: `<origin>/ws/diagrams/<diagram id>`. */
export const COLLAB_WS_PATH = '/ws/diagrams';

/** The diagram's source inside its Yjs document: a `Y.Text` of this name. */
export const COLLAB_TEXT = 'code';

/**
 * Message type of the server's "this is how the stored diagram stands" note:
 * a JSON {@link CollabMeta}. It travels next to the Yjs sync and awareness
 * messages (types 0–3) and only ever from server to client, so nobody who is
 * merely editing can forge it.
 */
export const COLLAB_MESSAGE_META = 100;

/**
 * Message type of the server's "the comments changed" note: a number that
 * grows with every change. Whoever shows the comments loads them again; the
 * comments themselves never travel this way, so that nobody's access is
 * judged twice.
 */
export const COLLAB_MESSAGE_COMMENTS = 101;

/** What the server tells everyone in a diagram about its stored state. */
export interface CollabMeta {
  title: string;
  theme: DiagramTheme;
  layout: DiagramLayout;
  /** The diagram's version counter, as last saved. */
  version: number;
  /** `textHash()` of the code as last saved to the database. */
  savedHash: string;
  /** ISO time of the last save. */
  savedAt: string;
  /**
   * Which incarnation of the document this is. It changes when the server
   * had to rebuild the document; a client holding an older one must start
   * again from a fresh copy (see `COLLAB_CLOSE.reset`).
   */
  epoch: number;
}

/**
 * Why the server closed a live connection. Codes 4400–4499 are final: the
 * client must not simply reconnect.
 */
export const COLLAB_CLOSE = {
  /** The person's access changed: reconnect and look at the diagram again. */
  accessChanged: 4001,
  /** The session has expired: renew it, then reconnect. */
  unauthenticated: 4401,
  /** No (or no longer any) access to this diagram. */
  forbidden: 4403,
  /** The diagram is gone: deleted, or moved to the trash. */
  gone: 4404,
  /** The document was rebuilt on the server: start again from a fresh copy. */
  reset: 4409,
  /** Too many connections, or messages that are too large or too frequent. */
  overloaded: 4429,
} as const;

/** Whoever is in a diagram right now, as shown to the others. */
export interface CollabUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** A colour for cursors and selections, stable per person. */
  color: string;
  /** The same colour, translucent, for selections. */
  colorLight: string;
  /** Whether this person can type, or only watch. */
  canEdit: boolean;
}

/**
 * A stable colour per person: the same in everybody's browser and from one
 * visit to the next. Dark enough to carry white text in both themes.
 */
export function presenceColor(userId: string): {
  color: string;
  colorLight: string;
} {
  let hash = 0;
  for (let index = 0; index < userId.length; index++) {
    hash = (hash * 31 + userId.charCodeAt(index)) | 0;
  }
  // Skip the muddy yellow-greens, where white text is hard to read.
  const hues = [4, 22, 160, 176, 196, 212, 232, 258, 282, 304, 326, 346];
  const hue = hues[Math.abs(hash) % hues.length];
  return {
    color: `hsl(${hue} 68% 38%)`,
    colorLight: `hsl(${hue} 68% 38% / 0.22)`,
  };
}

/** The smallest single replacement that turns `before` into `after`. */
export interface TextChange {
  /** Where the texts start to differ. */
  index: number;
  /** How many characters of `before` to remove there. */
  remove: number;
  /** What to put in their place. */
  insert: string;
}

/**
 * Finds the one edit between two texts by trimming what they have in common
 * at both ends. Applying an edit like this — rather than replacing the whole
 * text — is what keeps other people's cursors where they were.
 *
 * Returns null when the texts are the same.
 */
export function textChange(before: string, after: string): TextChange | null {
  if (before === after) return null;
  const limit = Math.min(before.length, after.length);
  let start = 0;
  while (start < limit && before[start] === after[start]) start++;
  let endBefore = before.length;
  let endAfter = after.length;
  while (
    endBefore > start &&
    endAfter > start &&
    before[endBefore - 1] === after[endAfter - 1]
  ) {
    endBefore--;
    endAfter--;
  }
  // Never cut a surrogate pair in half: step back onto its first unit.
  if (start > 0 && isHighSurrogate(before.charCodeAt(start - 1))) start--;
  if (
    endBefore < before.length &&
    isLowSurrogate(before.charCodeAt(endBefore))
  ) {
    endBefore++;
    endAfter++;
  }
  return {
    index: start,
    remove: endBefore - start,
    insert: after.slice(start, endAfter),
  };
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/**
 * A short fingerprint of a text. Not cryptographic — it only answers "is what
 * I have the same as what was saved?" identically on the server and in the
 * browser, without sending the text around.
 */
export function textHash(text: string): string {
  // cyrb53: two 32-bit halves mixed over the UTF-16 units.
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let index = 0; index < text.length; index++) {
    const unit = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ unit, 2654435761);
    h2 = Math.imul(h2 ^ unit, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const value = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return value.toString(36);
}
