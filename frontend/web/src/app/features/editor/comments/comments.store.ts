import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  type ElementRef as DiagramRef,
  type VisualElement,
  sameRef,
} from '@freagram/diagram-edit';
import {
  type DiagramIndex,
  type LocatedElement,
  indexDiagram,
} from '@freagram/diagram-render';
import {
  COMMENT_ANCHOR_TYPES,
  type CommentAnchorDto,
  type CommentAnchorType,
  type CommentPersonDto,
  type CommentThreadDto,
  MAX_ANCHOR_LENGTH,
  roleAtLeast,
} from '@freagram/shared';
import { apiErrorMessage } from '../../../core/api/api-error';
import { CommentsApi } from '../../../core/api/comments.api';
import { AuthService } from '../../../core/auth/auth.service';
import { msg } from '../../../core/i18n/i18n.service';
import { ToastService } from '../../../core/ui/toast';
import { EditorStore } from '../editor.store';
import { VisualEditor } from '../visual/visual-editor';

/** Where a thread is on the drawing right now. */
export interface ThreadPlace {
  /** The part it is about, as the drawing shows it. */
  located: LocatedElement;
  /** …and as the source has it, if the editor can read the source. */
  element: VisualElement | null;
  /** Found by its text: the part's id changed since the thread began. */
  moved: boolean;
}

/** A thread, with where it is. */
export interface PlacedThread {
  thread: CommentThreadDto;
  /** 1, 2, 3…: the number on its pin and in the list. */
  number: number;
  /** Null for a thread on the whole diagram, or one whose part is gone. */
  place: ThreadPlace | null;
  /** About a part of the drawing that is no longer there. */
  orphaned: boolean;
}

export type CommentsFilter = 'open' | 'resolved';

const isAnchorType = (type: string): type is CommentAnchorType =>
  (COMMENT_ANCHOR_TYPES as readonly string[]).includes(type);

/** The words a drawn part shows, on one line. */
function drawnText(located: LocatedElement): string {
  return located.labels
    .map((label) => label.textContent ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The comments on the diagram that is open: the threads, where each one is
 * on the drawing, and what the person is writing.
 *
 * Everybody who can open the diagram sees the comments; commenters, editors
 * and the owner write them. The list is loaded when the panel first opens
 * (or a pin is wanted), and again whenever the server says somebody changed
 * it.
 */
@Injectable()
export class CommentsStore {
  private readonly api = inject(CommentsApi);
  private readonly editor = inject(EditorStore);
  private readonly visual = inject(VisualEditor);
  private readonly toasts = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly open = signal(false);
  readonly filter = signal<CommentsFilter>('open');
  readonly status = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly threads = signal<CommentThreadDto[]>([]);
  /** The thread that is pointed out: on the canvas and in the list. */
  readonly focused = signal<string | null>(null);
  /** Waiting for a click on the part a new comment is to be about. */
  readonly placing = signal(false);
  /**
   * Where the comment being written goes: a part, or (null) the whole
   * diagram. Undefined while none is being written.
   */
  readonly draft = signal<CommentAnchorDto | null | undefined>(undefined);
  /** Something is being sent. */
  readonly busy = signal(false);
  /** Whom a comment can mention; loaded the first time it is wanted. */
  readonly people = signal<CommentPersonDto[]>([]);
  private peopleFor: string | null = null;

  /** `<diagram id>` the list was loaded for. */
  private loadedFor: string | null = null;
  private loadCount = 0;

  readonly me = computed(() => this.auth.user()?.id ?? null);

  /** Whether this person may write comments here, now. */
  readonly canComment = computed(() => {
    const diagram = this.editor.diagram();
    return (
      !!diagram &&
      roleAtLeast(diagram.role, 'commenter') &&
      diagram.deletedAt === null &&
      this.editor.preview() === null
    );
  });
  readonly isOwner = computed(() => this.editor.diagram()?.role === 'owner');

  /**
   * The parts of the drawing on the canvas. The visual editor's own reading
   * when it has one; otherwise read here, for people who may only look.
   */
  private readonly index = computed<DiagramIndex | null>(() => {
    const own = this.visual.index();
    if (own) return own;
    const rendered = this.editor.rendered();
    return rendered ? indexDiagram(this.editor.kind(), rendered.svg) : null;
  });

  /** Every thread, with its number and place, oldest first. */
  readonly placed = computed<PlacedThread[]>(() => {
    const index = this.index();
    const document = this.visual.document();
    // (The drawing is the live diagram's: a past version shows no pins.)
    const live = this.editor.preview() === null;
    return this.threads().map((thread, position) => {
      const place =
        live && index ? this.placeOf(thread, index, document) : null;
      return {
        thread,
        number: position + 1,
        place,
        orphaned: thread.anchor !== null && live && !!index && place === null,
      };
    });
  });

  readonly shown = computed(() => {
    const resolved = this.filter() === 'resolved';
    return this.placed().filter(
      (entry) => (entry.thread.resolvedAt !== null) === resolved,
    );
  });
  /** The part of the drawing the comment being written is about, if known. */
  readonly draftElement = computed(() => {
    const anchor = this.draft();
    if (!anchor) return null;
    const ref = { type: anchor.type, id: anchor.id };
    return (
      this.visual.document()?.elements.find((one) => sameRef(one.ref, ref)) ??
      null
    );
  });

  readonly openCount = computed(
    () => this.threads().filter((thread) => thread.resolvedAt === null).length,
  );
  readonly resolvedCount = computed(
    () => this.threads().length - this.openCount(),
  );

  /** Pins on the canvas: open threads on a part that is there. */
  readonly pins = computed(() =>
    this.placed().filter(
      (entry) =>
        entry.place !== null &&
        (entry.thread.resolvedAt === null ||
          entry.thread.id === this.focused()),
    ),
  );

  /** Where the focused thread's part is written in the code. */
  readonly highlight = computed(() => {
    const id = this.focused();
    if (!id || !this.open()) return null;
    const entry = this.placed().find((one) => one.thread.id === id);
    return entry?.place?.element?.source ?? null;
  });

  constructor() {
    // Another diagram: forget this one's comments.
    effect(() => {
      const id = this.editor.diagram()?.id ?? null;
      untracked(() => {
        if (this.loadedFor !== null && this.loadedFor !== id) this.reset();
      });
    });

    // Somebody changed the comments: load them again, if they are shown.
    effect(() => {
      const revision = this.editor.commentsRevision();
      untracked(() => {
        if (revision > 0 && this.loadedFor !== null) void this.load(true);
      });
    });

    // Pins are shown with the diagram, so the comments are loaded with it.
    effect(() => {
      const diagram = this.editor.diagram();
      const ready = this.editor.loadState() === 'ready';
      untracked(() => {
        if (diagram && ready && this.loadedFor !== diagram.id) {
          void this.load();
        }
      });
    });
  }

  // --- The panel ------------------------------------------------------------------------
  toggle(): void {
    if (this.open()) this.close();
    else this.show();
  }

  show(): void {
    this.open.set(true);
    if (this.loadedFor === null) void this.load();
  }

  close(): void {
    this.open.set(false);
    this.placing.set(false);
    this.draft.set(undefined);
    this.focused.set(null);
  }

  /** Points out a thread: opens the panel, shows it, and brings its part into view. */
  focus(threadId: string): void {
    const entry = this.placed().find((one) => one.thread.id === threadId);
    this.show();
    this.focused.set(threadId);
    if (entry) {
      this.filter.set(entry.thread.resolvedAt === null ? 'open' : 'resolved');
    }
  }

  /** The thread the address points to (`?comment=<id>`), once loaded. */
  private wanted: string | null = null;
  focusWhenLoaded(threadId: string): void {
    this.wanted = threadId;
    this.show();
    if (this.status() === 'ready') this.takeWanted();
  }

  private takeWanted(): void {
    const id = this.wanted;
    this.wanted = null;
    if (!id) return;
    if (this.threads().some((thread) => thread.id === id)) this.focus(id);
    else this.toasts.info(msg('That comment is no longer there.'));
  }

  // --- Writing --------------------------------------------------------------------------
  /** Begins a comment: on what is selected, or wherever is clicked next. */
  begin(): void {
    if (!this.canComment()) return;
    this.show();
    this.focused.set(null);
    this.filter.set('open');
    const selected = this.visual.selected();
    if (selected) {
      this.draft.set(this.anchorOf(selected.ref));
      this.placing.set(false);
      return;
    }
    this.draft.set(null);
    this.placing.set(true);
  }

  /** Begins a comment on the whole diagram. */
  beginOnWhole(): void {
    this.placing.set(false);
    this.draft.set(null);
  }

  cancel(): void {
    this.placing.set(false);
    this.draft.set(undefined);
  }

  /**
   * A click on the canvas while a place is being chosen. True if it was
   * taken for that (and nothing else should happen).
   */
  placeAt(target: Element | null): boolean {
    if (!this.placing()) return false;
    const ref = this.refAt(target);
    if (!ref) return true;
    this.draft.set(this.anchorOf(ref));
    this.placing.set(false);
    return true;
  }

  async create(body: string, mentions: string[]): Promise<boolean> {
    const diagram = this.editor.diagram();
    const anchor = this.draft();
    if (!diagram || anchor === undefined) return false;
    return this.send(async () => {
      const thread = await this.api.create(diagram.id, {
        body,
        anchor,
        mentions,
      });
      this.upsert(thread);
      this.draft.set(undefined);
      this.focused.set(thread.id);
    });
  }

  reply(threadId: string, body: string, mentions: string[]): Promise<boolean> {
    const diagram = this.editor.diagram();
    if (!diagram) return Promise.resolve(false);
    return this.send(async () => {
      const thread = await this.api.reply(diagram.id, threadId, {
        body,
        mentions,
      });
      this.upsert(thread);
      if (this.filter() === 'resolved') this.filter.set('open');
    });
  }

  edit(commentId: string, body: string): Promise<boolean> {
    const diagram = this.editor.diagram();
    if (!diagram) return Promise.resolve(false);
    return this.send(async () => {
      this.upsert(await this.api.edit(diagram.id, commentId, body));
    });
  }

  resolve(threadId: string, resolved: boolean): Promise<boolean> {
    const diagram = this.editor.diagram();
    if (!diagram) return Promise.resolve(false);
    return this.send(async () => {
      this.upsert(await this.api.resolve(diagram.id, threadId, resolved));
      this.toasts.success(
        resolved
          ? msg('Resolved. It is under “Resolved” now.')
          : msg('Opened again.'),
      );
    });
  }

  remove(threadId: string, commentId: string): Promise<boolean> {
    const diagram = this.editor.diagram();
    if (!diagram) return Promise.resolve(false);
    return this.send(async () => {
      await this.api.remove(diagram.id, commentId);
      if (threadId === commentId) {
        this.threads.update((threads) =>
          threads.filter((thread) => thread.id !== threadId),
        );
        if (this.focused() === threadId) this.focused.set(null);
      } else {
        this.threads.update((threads) =>
          threads.map((thread) =>
            thread.id === threadId
              ? {
                  ...thread,
                  comments: thread.comments.filter(
                    (comment) => comment.id !== commentId,
                  ),
                }
              : thread,
          ),
        );
      }
    });
  }

  /** Who can be mentioned. Loaded once per diagram. */
  async loadPeople(): Promise<void> {
    const diagram = this.editor.diagram();
    if (!diagram || !this.canComment() || this.peopleFor === diagram.id) return;
    this.peopleFor = diagram.id;
    try {
      this.people.set(await this.api.people(diagram.id));
    } catch {
      // Mentions are a convenience: a comment can be written without them.
      this.peopleFor = null;
    }
  }

  // --- Where threads are ------------------------------------------------------------------
  /** The part of the drawing a click landed on, if any. */
  refAt(target: Element | null): DiagramRef | null {
    const own = this.visual.refAt(target);
    if (own) return own;
    const hit = this.index()?.hit(target);
    return hit ? hit.ref : null;
  }

  private anchorOf(ref: DiagramRef): CommentAnchorDto | null {
    if (!isAnchorType(ref.type)) return null;
    const document = this.visual.document();
    const element = document?.elements.find((one) => sameRef(one.ref, ref));
    const located = this.index()?.find(ref);
    const label = (element?.text ?? (located ? drawnText(located) : ''))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_ANCHOR_LENGTH);
    return { type: ref.type, id: ref.id.slice(0, MAX_ANCHOR_LENGTH), label };
  }

  /** The part a thread is about, found by its id or else by its text. */
  private placeOf(
    thread: CommentThreadDto,
    index: DiagramIndex,
    document: ReturnType<VisualEditor['document']>,
  ): ThreadPlace | null {
    const anchor = thread.anchor;
    if (!anchor) return null;
    const ref = { type: anchor.type, id: anchor.id };
    const elementOf = (of: DiagramRef) =>
      document?.elements.find((one) => sameRef(one.ref, of)) ?? null;
    const located = index.find(ref);
    if (located) return { located, element: elementOf(ref), moved: false };
    if (anchor.label === '') return null;
    // Its id changed: the part that says the same, if exactly one does.
    const candidates = index.elements.filter(
      (one) =>
        one.ref.type === anchor.type &&
        (elementOf(one.ref)?.text ?? drawnText(one))
          .replace(/\s+/g, ' ')
          .trim() === anchor.label,
    );
    if (candidates.length !== 1) return null;
    const [found] = candidates;
    return { located: found, element: elementOf(found.ref), moved: true };
  }

  // --- Loading --------------------------------------------------------------------------
  async load(quiet = false): Promise<void> {
    const diagram = this.editor.diagram();
    if (!diagram) return;
    const count = ++this.loadCount;
    if (!quiet) this.status.set('loading');
    try {
      const threads = await this.api.list(diagram.id);
      // A newer load, or another diagram, has taken over.
      if (
        count !== this.loadCount ||
        this.editor.diagram()?.id !== diagram.id
      ) {
        return;
      }
      this.threads.set(threads);
      this.loadedFor = diagram.id;
      this.status.set('ready');
      this.takeWanted();
    } catch {
      if (count !== this.loadCount) return;
      if (!quiet) this.status.set('error');
    }
  }

  private reset(): void {
    this.loadCount++;
    this.loadedFor = null;
    this.peopleFor = null;
    this.threads.set([]);
    this.people.set([]);
    this.status.set('idle');
    this.close();
  }

  private upsert(thread: CommentThreadDto): void {
    this.threads.update((threads) =>
      threads.some((one) => one.id === thread.id)
        ? threads.map((one) => (one.id === thread.id ? thread : one))
        : [...threads, thread],
    );
  }

  private async send(action: () => Promise<void>): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    try {
      await action();
      return true;
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not save the comment. Try again.')),
      );
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
