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
  /** Everybody else who has the diagram open: one entry per person. */
  readonly people: Signal<CollabUser[]>;
  /** What the others have selected on the canvas (one entry per tab). */
  readonly selections: Signal<RemoteSelection[]>;
  /** Tells the others what this tab has selected on the canvas. */
  shareSelection(refs: CanvasRef[]): void;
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
  private sharedSelection = '[]';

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
    this.undoManager.destroy();
    this.awareness.destroy();
    this.doc.destroy();
  }

  private readonly onPresenceChange = (): void => {
    const others = new Map<string, CollabUser>();
    const selections: RemoteSelection[] = [];
    for (const [clientId, state] of this.awareness.getStates()) {
      if (clientId === this.doc.clientID) continue;
      const user: unknown = state['user'];
      // The same person in another tab is still just that person.
      if (!isCollabUser(user) || user.id === this.me.id) continue;
      const canvas: unknown = state['canvas'];
      if (isCanvasRefs(canvas) && canvas.length > 0) {
        selections.push({ user, refs: canvas });
      }
      const known = others.get(user.id);
      if (!known || (user.canEdit && !known.canEdit)) others.set(user.id, user);
    }
    this.people.set(
      [...others.values()].sort((a, b) => a.name.localeCompare(b.name)),
    );
    this.selections.set(selections);
  };
}
