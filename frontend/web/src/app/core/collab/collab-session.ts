import { type Signal, signal } from '@angular/core';
import {
  COLLAB_TEXT,
  type CollabMeta,
  type CollabUser,
  textChange,
} from '@freagram/shared';
import { Awareness } from 'y-protocols/awareness';
import * as Y from 'yjs';

/**
 * Why a live session cannot go on:
 *
 * - gone:           the diagram was deleted or trashed, or access was removed
 * - access-changed: the person's role changed (editor ⇄ viewer)
 * - reset:          the server rebuilt the document; this copy is obsolete
 * - unavailable:    the server will not take the connection right now
 */
export type CollabEnd = 'gone' | 'access-changed' | 'reset' | 'unavailable';

/** An element of the drawing: as the visual editor names it. */
export interface CanvasRef {
  type: string;
  id: string;
}

/** What somebody else has selected on the canvas. */
export interface RemoteSelection {
  user: CollabUser;
  refs: CanvasRef[];
}

/** Where somebody's mouse is over the drawing, in the drawing's own units. */
export interface CanvasPoint {
  x: number;
  y: number;
}

/** Somebody else's mouse over the drawing (one entry per tab). */
export interface RemotePointer extends CanvasPoint {
  /** The tab it is in: two tabs of one person are two pointers. */
  key: number;
  user: CollabUser;
}

function isCanvasPoint(value: unknown): value is CanvasPoint {
  const point = value as Partial<CanvasPoint> | null;
  return (
    typeof point === 'object' &&
    point !== null &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y)
  );
}

/** A pointer is sent at most this often: about twenty times a second. */
const POINTER_EVERY_MS = 50;

function isCanvasRefs(value: unknown): value is CanvasRef[] {
  return (
    Array.isArray(value) &&
    value.length <= 50 &&
    value.every(
      (ref) =>
        typeof ref === 'object' &&
        ref !== null &&
        typeof (ref as CanvasRef).type === 'string' &&
        typeof (ref as CanvasRef).id === 'string',
    )
  );
}

/** What the code editor needs to bind itself to the shared document. */
export interface CollabBinding {
  text: Y.Text;
  awareness: Awareness;
  undoManager: Y.UndoManager;
}

/** One diagram, open for live editing in this tab. */
export interface CollabSession extends CollabBinding {
  /** True once the server's document has arrived — and from then on. */
  readonly synced: Signal<boolean>;
  /** Whether changes are travelling to and from the server right now. */
  readonly connected: Signal<boolean>;
  /** The server's latest word on the stored diagram. */
  readonly meta: Signal<CollabMeta | null>;
  /**
   * Grows each time the server says the diagram's comments changed: whoever
   * shows them loads them again. 0 until the first such note.
   */
  readonly commentsRevision: Signal<number>;
  /** Everybody else who has the diagram open: one entry per person. */
  readonly people: Signal<CollabUser[]>;
  /** What the others have selected on the canvas (one entry per tab). */
  readonly selections: Signal<RemoteSelection[]>;
  /** Tells the others what this tab has selected on the canvas. */
  shareSelection(refs: CanvasRef[]): void;
  /** Where the others' mice are over the drawing. */
  readonly pointers: Signal<RemotePointer[]>;
  /** Tells the others where this tab's mouse is (null: not over the drawing). */
  sharePointer(point: CanvasPoint | null): void;
  /** Set when the session is over (see {@link CollabEnd}). */
  readonly ended: Signal<CollabEnd | null>;
  /** Changes the text to `code` by one minimal edit, which can be undone. */
  replaceText(code: string): void;
  destroy(): void;
}

/**
 * Opens live sessions. The application provides the WebSocket one; where
 * none is provided (most tests), the editor saves through the REST API.
 */
export abstract class CollabConnector {
  abstract open(
    diagramId: string,
    options: { canEdit: boolean },
  ): CollabSession;
}

/** Marks edits this tab made by other means than typing (toolbar actions). */
export const LOCAL_EDIT = 'freagram:local-edit';

function isCollabUser(value: unknown): value is CollabUser {
  const user = value as Partial<CollabUser> | null;
  return (
    typeof user === 'object' &&
    user !== null &&
    typeof user.id === 'string' &&
    typeof user.name === 'string' &&
    typeof user.color === 'string'
  );
}

/**
 * This tab's copy of a diagram's shared document, with everything that
 * hangs off it: presence, undo history, and who else is here.
 */
export class CollabDocument implements CollabBinding {
  readonly doc = new Y.Doc();
  readonly text = this.doc.getText(COLLAB_TEXT);
  readonly awareness = new Awareness(this.doc);
  /**
   * Undo only ever takes back this tab's own edits: toolbar actions (marked
   * `LOCAL_EDIT`) and typing (the editor binding adds its own mark).
   */
  readonly undoManager = new Y.UndoManager(this.text, {
    trackedOrigins: new Set<unknown>([LOCAL_EDIT]),
  });
  readonly people = signal<CollabUser[]>([]);
  readonly selections = signal<RemoteSelection[]>([]);
  readonly pointers = signal<RemotePointer[]>([]);
  private sharedSelection = '[]';
  private sharedPointer: string | null = null;
  private pendingPointer: CanvasPoint | null = null;
  private pointerTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(protected readonly me: CollabUser) {
    this.announce();
    this.awareness.on('change', this.onPresenceChange);
  }

  /** Says who this tab is. Repeated on every (re)connect. */
  protected announce(): void {
    this.awareness.setLocalStateField('user', this.me);
  }

  shareSelection(refs: CanvasRef[]): void {
    const plain = refs.slice(0, 50).map(({ type, id }) => ({ type, id }));
    const json = JSON.stringify(plain);
    // (Presence goes to everybody: only when it changes.)
    if (json === this.sharedSelection) return;
    this.sharedSelection = json;
    this.awareness.setLocalStateField('canvas', plain);
  }

  sharePointer(point: CanvasPoint | null): void {
    this.pendingPointer = point && {
      x: Math.round(point.x),
      y: Math.round(point.y),
    };
    // At once, then at most every POINTER_EVERY_MS: the last place counts.
    if (this.pointerTimer) return;
    this.sendPointer();
    this.pointerTimer = setTimeout(() => {
      this.pointerTimer = null;
      this.sendPointer();
    }, POINTER_EVERY_MS);
  }

  private sendPointer(): void {
    const json = JSON.stringify(this.pendingPointer);
    if (json === this.sharedPointer) return;
    this.sharedPointer = json;
    this.awareness.setLocalStateField('pointer', this.pendingPointer);
  }

  replaceText(code: string): void {
    const change = textChange(this.text.toString(), code);
    if (!change) return;
    // One step of its own in the undo history: a change made with a button
    // is not part of the typing (or the button) just before or after it.
    this.undoManager.stopCapturing();
    this.doc.transact(() => {
      if (change.remove > 0) this.text.delete(change.index, change.remove);
      if (change.insert) this.text.insert(change.index, change.insert);
    }, LOCAL_EDIT);
    this.undoManager.stopCapturing();
  }

  destroy(): void {
    this.awareness.off('change', this.onPresenceChange);
    if (this.pointerTimer) clearTimeout(this.pointerTimer);
    this.undoManager.destroy();
    this.awareness.destroy();
    this.doc.destroy();
  }

  private readonly onPresenceChange = (): void => {
    const others = new Map<string, CollabUser>();
    const selections: RemoteSelection[] = [];
    const pointers: RemotePointer[] = [];
    for (const [clientId, state] of this.awareness.getStates()) {
      if (clientId === this.doc.clientID) continue;
      const user: unknown = state['user'];
      // The same person in another tab is still just that person.
      if (!isCollabUser(user) || user.id === this.me.id) continue;
      const canvas: unknown = state['canvas'];
      if (isCanvasRefs(canvas) && canvas.length > 0) {
        selections.push({ user, refs: canvas });
      }
      const pointer: unknown = state['pointer'];
      if (isCanvasPoint(pointer)) {
        pointers.push({ key: clientId, user, x: pointer.x, y: pointer.y });
      }
      const known = others.get(user.id);
      if (!known || (user.canEdit && !known.canEdit)) others.set(user.id, user);
    }
    // (Presence changes with every move of somebody's mouse: what did not
    // change is not set again.)
    const people = [...others.values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    if (JSON.stringify(people) !== JSON.stringify(this.people())) {
      this.people.set(people);
    }
    if (JSON.stringify(selections) !== JSON.stringify(this.selections())) {
      this.selections.set(selections);
    }
    this.pointers.set(pointers);
  };
}
