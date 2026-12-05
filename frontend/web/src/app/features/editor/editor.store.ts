import { HttpErrorResponse } from '@angular/common/http';
import {
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  type CollabMeta,
  type DiagramDto,
  type DiagramError,
  type DiagramLayout,
  type DiagramVersionDto,
  type DiagramTheme,
  type FlowDirection,
  type VersionConflictBody,
  detectDiagramKind,
  getFlowchartDirection,
  setFlowchartDirection,
  supportsLayoutChoice,
  textHash,
  themeForMode,
  themeMeta,
  clearedDiagramCode,
  roleAtLeast,
} from '@freagram/shared';
import { apiErrorCode, apiErrorMessage } from '../../core/api/api-error';
import { DiagramsApi } from '../../core/api/diagrams.api';
import {
  type CollabBinding,
  CollabConnector,
  type CollabEnd,
  type CollabSession,
} from '../../core/collab/collab-session';
import type { CanvasPoint, CanvasRef } from '../../core/collab/collab-session';
import {
  MermaidRenderer,
  type RenderedDiagram,
} from '../../core/mermaid/mermaid-renderer';
import { ThemeService } from '../../core/theme/theme.service';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { ToastService } from '../../core/ui/toast';
import { msg } from '../../core/i18n/i18n.service';

export type LoadState = 'loading' | 'ready' | 'missing' | 'error';

/**
 * - saved:    the server has exactly what is in the editor
 * - unsaved:  there are edits waiting for the autosave timer
 * - saving:   a save is in flight
 * - offline:  the last save could not reach the server; it is retried
 * - conflict: the server has a newer version than the one being edited
 * - error:    the server refused the save for another reason
 *
 * While editing live there is no timer and no conflict: what is typed goes
 * to the server at once (`saving` until it confirms the save), or waits for
 * the connection to come back (`offline`).
 */
export type SaveState =
  | 'saved'
  | 'unsaved'
  | 'saving'
  | 'offline'
  | 'conflict'
  | 'error';

/**
 * How the diagram is being edited:
 *
 * - off:        through the REST API, saving by itself (no live connection)
 * - connecting: waiting for the shared document; nothing can be typed yet
 * - on:         live, together with everyone else who has it open
 */
export type LiveState = 'off' | 'connecting' | 'on';

/** Typing pauses this long before the diagram is redrawn / saved. */
export const RENDER_DEBOUNCE_MS = 250;
/**
 * A large diagram takes Mermaid a while to draw. The pause before drawing
 * grows with how long the last drawing took (so that typing is not held up
 * by a drawing after every word), up to this.
 */
export const MAX_RENDER_DEBOUNCE_MS = 2000;
export const AUTOSAVE_DEBOUNCE_MS = 1200;
const OFFLINE_RETRY_MS = 5000;
/** How long to wait for the live connection before editing without it. */
export const LIVE_CONNECT_TIMEOUT_MS = 6000;

/**
 * State of one open diagram: the source being edited, its rendering, and how
 * it is kept in step with the server. Provided by EditorPage, so it lives
 * exactly as long as the page.
 *
 * Normally the diagram is edited **live**: the source is a shared document
 * that everyone who has it open changes together, and the server saves it.
 * Where that is not possible (no connection to the live service, or a
 * diagram in the trash) the store works as it did before there was live
 * editing: it saves through the REST API, with version checks.
 */
@Injectable()
export class EditorStore {
  private readonly api = inject(DiagramsApi);
  private readonly renderer = inject(MermaidRenderer);
  private readonly toasts = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly page = inject(ThemeService);
  private readonly connector = inject(CollabConnector, { optional: true });

  readonly loadState = signal<LoadState>('loading');
  readonly diagram = signal<DiagramDto | null>(null);
  /** What is in the editor right now. */
  readonly code = signal('');

  readonly saveState = signal<SaveState>('saved');
  readonly lastSavedAt = signal<Date | null>(null);
  /** The server's version when a conflict was detected. */
  readonly conflictVersion = signal<number | null>(null);

  /** The last render that succeeded; stays on screen while there is an error. */
  readonly rendered = signal<RenderedDiagram | null>(null);
  /**
   * The source that drawing was made from. While somebody types, the
   * drawing is a moment behind the source; whoever works with both (the
   * visual editor) needs to know when they are the same.
   */
  readonly renderedCode = signal<string | null>(null);
  readonly renderError = signal<DiagramError | null>(null);
  readonly rendering = signal(false);

  readonly canEdit = computed(() => {
    const diagram = this.diagram();
    return (
      !!diagram &&
      roleAtLeast(diagram.role, 'editor') &&
      diagram.deletedAt === null
    );
  });
  /** A past version being looked at instead of the live source. */
  readonly preview = signal<DiagramVersionDto | null>(null);
  /** What the editor and the canvas show: the preview, or the live source. */
  readonly shownCode = computed(() => this.preview()?.code ?? this.code());

  // --- Live editing ------------------------------------------------------------------
  readonly liveState = signal<LiveState>('off');
  private readonly session = signal<CollabSession | null>(null);
  /** Grows whenever somebody changes the comments (see CommentsStore). */
  readonly commentsRevision = computed(
    () => this.session()?.commentsRevision() ?? 0,
  );
  /** Whether live edits are travelling right now (false while reconnecting). */
  readonly liveConnected = computed(
    () => this.liveState() === 'on' && (this.session()?.connected() ?? false),
  );
  /** Everybody else who has the diagram open. */
  readonly people = computed(() =>
    this.liveState() === 'on' ? (this.session()?.people() ?? []) : [],
  );
  /** What the others have selected on the canvas. */
  readonly remoteSelections = computed(() =>
    this.liveState() === 'on' ? (this.session()?.selections() ?? []) : [],
  );

  /** Tells the others what is selected here on the canvas. */
  shareSelection(refs: CanvasRef[]): void {
    if (this.liveState() === 'on') this.session()?.shareSelection(refs);
  }

  /** Where the others' mice are over the drawing. */
  readonly remotePointers = computed(() =>
    this.liveState() === 'on' ? (this.session()?.pointers() ?? []) : [],
  );

  sharePointer(point: CanvasPoint | null): void {
    if (this.liveState() === 'on') this.session()?.sharePointer(point);
  }

  /**
   * What the code editor binds to while editing live. Not while a past
   * version is shown: the editor then holds that version's text, which must
   * never find its way into the shared document.
   */
  readonly collab = computed<CollabBinding | null>(() => {
    const session = this.session();
    if (!session || this.liveState() !== 'on' || this.preview()) return null;
    return session;
  });

  /**
   * May be typed in right now: not a viewer, not in the trash, no preview —
   * and not while the shared document is still on its way.
   */
  readonly editable = computed(
    () =>
      this.canEdit() &&
      this.preview() === null &&
      this.liveState() !== 'connecting',
  );
  readonly isOwner = computed(() => this.diagram()?.role === 'owner');
  readonly kind = computed(() => detectDiagramKind(this.code()));
  /** Whether Dagre vs ELK is a real choice for this kind of diagram. */
  readonly supportsLayout = computed(() => supportsLayoutChoice(this.kind()));
  /** Null when the diagram is not a flowchart. */
  readonly direction = computed(() => getFlowchartDirection(this.code()));
  /**
   * The theme the diagram is shown in: its own, or its twin when that suits
   * the page better. The canvas always matches the light or dark app around
   * it; what is stored for the diagram stays as it is.
   */
  readonly displayTheme = computed(() =>
    themeForMode(
      this.diagram()?.theme ?? 'default',
      this.page.resolved() === 'dark',
    ),
  );
  readonly theme = computed(() => themeMeta(this.displayTheme()));
  /**
   * Whether leaving now would lose something. Live, what is typed is with
   * the server within moments — unless the connection is down.
   */
  readonly hasUnsavedChanges = computed(() =>
    this.liveState() === 'on'
      ? this.saveState() === 'offline'
      : this.saveState() !== 'saved',
  );

  /** The source the server is known to have, and its version. */
  private savedCode = '';
  private baseVersion = 0;

  private saving = false;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private renderTimer: ReturnType<typeof setTimeout> | undefined;
  private renderSequence = 0;
  /** The drawing under way, and whether another was asked for meanwhile. */
  private drawing: Promise<void> | null = null;
  private drawAgain = false;
  /** How long the last drawing took. */
  private lastRenderMs = 0;
  private loadSequence = 0;

  private liveTimer: ReturnType<typeof setTimeout> | undefined;
  /** Set once live editing has been given up for this visit. */
  private liveGivenUp = false;
  /** The last word from the server, to tell what has changed in the next. */
  private lastMeta: CollabMeta | null = null;

  constructor() {
    // Whatever the live session reports — the document arrived, the stored
    // diagram changed, the connection dropped, the session ended.
    effect(() => {
      const session = this.session();
      if (!session) return;
      const report = {
        synced: session.synced(),
        connected: session.connected(),
        meta: session.meta(),
        ended: session.ended(),
      };
      untracked(() => this.onLiveReport(session, report));
    });

    // The page turned light or dark: draw the diagram in the matching theme.
    // (A change of the diagram's own theme draws it where it happens.)
    let pageWasDark: boolean | null = null;
    effect(() => {
      const dark = this.page.resolved() === 'dark';
      const changed = pageWasDark !== null && pageWasDark !== dark;
      pageWasDark = dark;
      if (changed && untracked(() => this.diagram())) {
        untracked(() => void this.renderNow());
      }
    });

    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.renderTimer);
      clearTimeout(this.saveTimer);
      this.renderSequence++;
      // Leaving the page: do not lose the last few keystrokes. (Live, they
      // are with the server already, which saves when the last tab closes.)
      if (this.liveState() !== 'on' && this.saveState() === 'unsaved') {
        void this.save();
      }
      this.stopLive();
    });
  }

  // --- Loading ---------------------------------------------------------------------
  /**
   * Opens a diagram. Safe to call from an effect: nothing it reads on the
   * way becomes a reason for that effect to run again.
   */
  load(id: string): Promise<void> {
    return untracked(() => this.open(id));
  }

  private async open(id: string): Promise<void> {
    const sequence = ++this.loadSequence;
    clearTimeout(this.saveTimer);
    clearTimeout(this.renderTimer);
    this.stopLive();
    this.liveGivenUp = false;
    this.loadState.set('loading');
    this.preview.set(null);
    this.rendered.set(null);
    this.renderedCode.set(null);
    this.renderError.set(null);
    try {
      const diagram = await this.api.get(id);
      if (sequence !== this.loadSequence) return;
      this.adopt(diagram);
      this.loadState.set('ready');
      void this.renderNow();
      this.startLive(diagram);
    } catch (error) {
      if (sequence !== this.loadSequence) return;
      const missing =
        error instanceof HttpErrorResponse &&
        (error.status === 404 || error.status === 400);
      this.loadState.set(missing ? 'missing' : 'error');
    }
  }

  /** Takes the server's copy as the new baseline. */
  private adopt(diagram: DiagramDto): void {
    this.diagram.set(diagram);
    this.code.set(diagram.code);
    this.savedCode = diagram.code;
    this.baseVersion = diagram.version;
    this.conflictVersion.set(null);
    this.saveState.set('saved');
  }

  /** Shows a past version instead of the live source, or returns to it. */
  showPreview(version: DiagramVersionDto | null): void {
    this.preview.set(version);
    void this.renderNow();
  }

  /** A restore (or any server-side change we asked for) became the truth. */
  adoptServerState(diagram: DiagramDto): void {
    if (this.liveState() === 'on') {
      // The text itself arrives through the shared document, as an edit.
      this.diagram.set(diagram);
      this.preview.set(null);
      void this.renderNow();
      return;
    }
    this.adopt(diagram);
    this.preview.set(null);
    void this.renderNow();
  }

  // --- Live editing ------------------------------------------------------------------
  private startLive(diagram: DiagramDto): void {
    if (!this.connector || this.liveGivenUp || diagram.deletedAt) return;
    this.liveState.set('connecting');
    this.lastMeta = null;
    const session = this.connector.open(diagram.id, {
      canEdit: roleAtLeast(diagram.role, 'editor'),
    });
    session.text.observe(this.onLiveText);
    this.session.set(session);
    // Better to edit without live collaboration than not at all.
    this.liveTimer = setTimeout(() => {
      if (this.liveState() === 'connecting') this.giveUpLive();
    }, LIVE_CONNECT_TIMEOUT_MS);
  }

  private stopLive(): void {
    clearTimeout(this.liveTimer);
    const session = this.session();
    if (session) {
      session.text.unobserve(this.onLiveText);
      session.destroy();
      this.session.set(null);
    }
    this.liveState.set('off');
  }

  /** Carries on through the REST API, from what the server has stored. */
  private giveUpLive(): void {
    this.liveGivenUp = true;
    const wasLive = this.liveState() === 'on';
    this.stopLive();
    if (wasLive) void this.rejoin();
    this.toasts.info(
      msg(
        'Live collaboration is not available right now. Your changes are still saved.',
      ),
    );
  }

  private onLiveReport(
    session: CollabSession,
    report: {
      synced: boolean;
      connected: boolean;
      meta: CollabMeta | null;
      ended: CollabEnd | null;
    },
  ): void {
    if (session !== this.session()) return;
    if (report.ended) {
      this.onLiveEnded(report.ended);
      return;
    }
    if (!report.synced || !report.meta) return;
    if (this.liveState() === 'connecting') {
      clearTimeout(this.liveTimer);
      clearTimeout(this.saveTimer);
      this.liveState.set('on');
      this.takeLiveText(session);
    }
    this.applyMeta(report.meta);
    this.updateLiveSaveState();
  }

  /** The shared document changed: somebody typed — maybe this tab. */
  private readonly onLiveText = (): void => {
    const session = this.session();
    if (session && this.liveState() === 'on') this.takeLiveText(session);
  };

  private takeLiveText(session: CollabSession): void {
    const code = session.text.toString();
    if (code !== this.code()) {
      this.code.set(code);
      this.scheduleRender();
    }
    this.updateLiveSaveState();
  }

  private updateLiveSaveState(): void {
    const session = this.session();
    const meta = session?.meta();
    if (!session || !meta || this.liveState() !== 'on') return;
    if (textHash(this.code()) === meta.savedHash) {
      this.saveState.set('saved');
      this.lastSavedAt.set(new Date(meta.savedAt));
    } else {
      this.saveState.set(session.connected() ? 'saving' : 'offline');
    }
  }

  /** Takes over what the server says about the stored diagram. */
  private applyMeta(meta: CollabMeta): void {
    const before = this.lastMeta;
    const diagram = this.diagram();
    this.lastMeta = meta;
    if (!diagram) return;
    // Title and looks are only taken over when *they* changed on the
    // server, so that a change made here a moment ago is not undone by an
    // older report still on its way.
    const title =
      (!before || before.title !== meta.title) && diagram.title !== meta.title;
    const theme =
      (!before || before.theme !== meta.theme) && diagram.theme !== meta.theme;
    const layout =
      (!before || before.layout !== meta.layout) &&
      diagram.layout !== meta.layout;
    const restyled = theme || layout;
    this.diagram.set({
      ...diagram,
      version: meta.version,
      updatedAt: meta.savedAt,
      ...(title && { title: meta.title }),
      ...(theme && { theme: meta.theme }),
      ...(layout && { layout: meta.layout }),
    });
    this.baseVersion = meta.version;
    if (restyled) void this.renderNow();
  }

  private onLiveEnded(reason: CollabEnd): void {
    if (reason === 'unavailable') {
      this.giveUpLive();
      return;
    }
    // The diagram is gone, this person's access changed, or the shared
    // document was rebuilt: in each case, look at the diagram afresh.
    this.stopLive();
    void this.rejoin();
  }

  /** Loads the diagram again without taking the page away. */
  private async rejoin(): Promise<void> {
    const id = this.diagram()?.id;
    if (!id) return;
    const sequence = ++this.loadSequence;
    try {
      const diagram = await this.api.get(id);
      if (sequence !== this.loadSequence) return;
      this.adopt(diagram);
      void this.renderNow();
      this.startLive(diagram);
    } catch (error) {
      if (sequence !== this.loadSequence) return;
      const missing =
        error instanceof HttpErrorResponse &&
        (error.status === 404 || error.status === 400);
      this.loadState.set(missing ? 'missing' : 'error');
    }
  }

  // --- Editing -----------------------------------------------------------------------
  /** The source changed (typing, a toolbar action, a restore…). */
  edit(code: string): void {
    if (!this.editable() || code === this.code()) return;
    if (this.liveState() === 'on') {
      // An edit to the shared document; it comes back through `onLiveText`.
      this.session()?.replaceText(code);
      return;
    }
    this.code.set(code);
    this.scheduleRender();
    if (this.saveState() !== 'conflict') {
      this.saveState.set(code === this.savedCode ? 'saved' : 'unsaved');
      this.scheduleSave();
    }
  }

  /** Whether there is anything to clear away. */
  readonly clearable = computed(
    () =>
      this.editable() &&
      clearedDiagramCode(this.code()).trim() !== this.code().trim(),
  );

  /**
   * Takes everything off the diagram, keeping its type and settings, once the
   * user has said so. It is one edit: Undo, or the history, brings it back.
   */
  async clearAll(): Promise<void> {
    if (!this.clearable()) return;
    const sure = await this.confirm.confirm({
      title: msg('Clear the whole diagram?'),
      message: msg(
        'Every node, line, label and group goes, for everyone editing it. Undo (Ctrl/⌘ + Z) or the version history brings it back.',
      ),
      confirmLabel: msg('Clear all'),
      danger: true,
    });
    if (!sure) return;
    this.edit(clearedDiagramCode(this.code()));
  }

  setDirection(direction: FlowDirection): void {
    this.edit(setFlowchartDirection(this.code(), direction));
  }

  // --- Rendering -------------------------------------------------------------------
  private scheduleRender(): void {
    clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(
      () => void this.renderNow(),
      this.renderDelay(),
    );
  }

  /** How long to wait after the last keystroke before drawing. */
  private renderDelay(): number {
    return Math.min(
      MAX_RENDER_DEBOUNCE_MS,
      Math.max(RENDER_DEBOUNCE_MS, Math.round(this.lastRenderMs * 1.5)),
    );
  }

  /**
   * Draws what is shown, now. Resolves when the drawing of the latest
   * source is there.
   *
   * Mermaid draws one diagram at a time and cannot be interrupted. So
   * whatever is asked for while a drawing is under way waits for it — and
   * of all that was asked for meanwhile, only the last is drawn. (Typing in
   * a large diagram would otherwise queue up a drawing per pause, each one
   * out of date before it starts.)
   */
  renderNow(): Promise<void> {
    clearTimeout(this.renderTimer);
    if (this.drawing) {
      this.drawAgain = true;
      return this.drawing;
    }
    this.drawing = this.draw();
    return this.drawing;
  }

  private async draw(): Promise<void> {
    try {
      do {
        this.drawAgain = false;
        await this.drawOnce();
      } while (this.drawAgain);
    } finally {
      // In one go with leaving the loop: there must be no moment at which
      // a request is still taken on board and nobody is left to serve it.
      this.drawing = null;
      this.rendering.set(false);
    }
  }

  private async drawOnce(): Promise<void> {
    const diagram = this.diagram();
    if (!diagram) return;
    const sequence = ++this.renderSequence;
    this.rendering.set(true);
    const code = this.shownCode();
    const started = performance.now();
    const outcome = await this.renderer.render(code, {
      theme: this.displayTheme(),
      layout: diagram.layout,
    });
    this.lastRenderMs = performance.now() - started;
    // The page has turned to another diagram meanwhile: not its drawing.
    if (sequence !== this.renderSequence) return;
    if (outcome.ok) {
      this.rendered.set(outcome);
      this.renderedCode.set(code);
      this.renderError.set(null);
    } else {
      this.renderError.set(outcome.error);
    }
  }

  // --- Saving ----------------------------------------------------------------------
  private scheduleSave(delay = AUTOSAVE_DEBOUNCE_MS): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), delay);
  }

  /**
   * Saves now. The autosave timer calls it plainly; an explicit save
   * (Cmd/Ctrl+S) passes `checkpoint`, which also marks this state as a point
   * of its own in the version history.
   */
  async save(options: { checkpoint?: boolean } = {}): Promise<void> {
    clearTimeout(this.saveTimer);
    const diagram = this.diagram();
    if (!diagram || !this.canEdit() || this.saving) return;
    if (this.liveState() !== 'off') {
      // Live, the server saves by itself. An explicit save asks it to do so
      // now, and to make this state a point of its own in the history.
      if (options.checkpoint && this.liveState() === 'on') {
        await this.checkpointLive(diagram.id);
      }
      return;
    }
    if (this.saveState() === 'conflict') return;
    const checkpoint = options.checkpoint === true;

    const code = this.code();
    if (code === this.savedCode) {
      this.saveState.set('saved');
      if (checkpoint) {
        // Nothing new to store, but the user asked for a history entry.
        await this.api
          .update(diagram.id, { checkpoint: true })
          .catch(() => undefined);
      }
      return;
    }

    this.saving = true;
    this.saveState.set('saving');
    try {
      const updated = await this.api.update(diagram.id, {
        code,
        version: this.baseVersion,
        ...(checkpoint && { checkpoint: true }),
      });
      this.savedCode = code;
      this.baseVersion = updated.version;
      this.lastSavedAt.set(new Date());
      this.diagram.update(
        (current) =>
          current && {
            ...current,
            version: updated.version,
            kind: updated.kind,
            excerpt: updated.excerpt,
            sizeBytes: updated.sizeBytes,
            parts: updated.parts,
            updatedAt: updated.updatedAt,
          },
      );
      this.saveState.set(this.code() === code ? 'saved' : 'unsaved');
    } catch (error) {
      this.onSaveFailed(error);
    } finally {
      this.saving = false;
      // Typed while the request was in flight: save again soon.
      if (this.saveState() === 'unsaved') this.scheduleSave();
    }
  }

  private async checkpointLive(id: string): Promise<void> {
    if (!this.liveConnected()) {
      this.toasts.error(
        msg(
          'You are offline. Your changes will be saved when you are back online.',
        ),
      );
      return;
    }
    try {
      await this.api.update(id, { checkpoint: true });
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not save the diagram.')),
      );
    }
  }

  private onSaveFailed(error: unknown): void {
    if (apiErrorCode(error) === 'version_conflict') {
      const body = (error as HttpErrorResponse).error as VersionConflictBody;
      this.conflictVersion.set(body.currentVersion);
      this.saveState.set('conflict');
      return;
    }
    if (error instanceof HttpErrorResponse && error.status === 0) {
      this.saveState.set('offline');
      this.scheduleRetry();
      return;
    }
    this.saveState.set('error');
    this.toasts.error(
      apiErrorMessage(error, msg('Could not save the diagram.')),
    );
  }

  private scheduleRetry(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      if (this.saveState() !== 'offline') return;
      this.saveState.set('unsaved');
      void this.save();
    }, OFFLINE_RETRY_MS);
  }

  /** Try again after an error or while offline. */
  retrySave(): void {
    // Live, reconnecting (and with it, saving) is retried automatically.
    if (this.liveState() !== 'off') return;
    if (this.saveState() === 'offline' || this.saveState() === 'error') {
      this.saveState.set('unsaved');
      void this.save();
    }
  }

  /** Conflict: throw away the local edits and take what the server has. */
  async takeTheirs(): Promise<void> {
    const diagram = this.diagram();
    if (!diagram) return;
    try {
      this.adopt(await this.api.get(diagram.id));
      void this.renderNow();
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not load the latest version.')),
      );
    }
  }

  /** Conflict: knowingly replace the server's version with the local edits. */
  async keepMine(): Promise<void> {
    const version = this.conflictVersion();
    if (version === null) return;
    this.baseVersion = version;
    this.conflictVersion.set(null);
    this.saveState.set('unsaved');
    await this.save();
  }

  // --- Title, theme, layout ---------------------------------------------------
  async rename(title: string): Promise<void> {
    const diagram = this.diagram();
    const trimmed = title.trim();
    if (!diagram || !trimmed || trimmed === diagram.title) return;
    this.diagram.set({ ...diagram, title: trimmed }); // optimistic
    try {
      const updated = await this.api.update(diagram.id, { title: trimmed });
      this.diagram.update(
        (current) => current && { ...current, title: updated.title },
      );
    } catch (error) {
      this.diagram.update(
        (current) => current && { ...current, title: diagram.title },
      );
      this.toasts.error(
        apiErrorMessage(error, msg('Could not rename the diagram.')),
      );
    }
  }

  /** Picks a theme for the diagram; the page turns light or dark with it. */
  setTheme(theme: DiagramTheme): Promise<void> {
    const dark = themeMeta(theme).dark;
    if ((this.page.resolved() === 'dark') !== dark) {
      this.page.set(dark ? 'dark' : 'light');
    }
    return this.restyle({ theme });
  }

  setLayout(layout: DiagramLayout): Promise<void> {
    return this.restyle({ layout });
  }

  private async restyle(
    change: { theme: DiagramTheme } | { layout: DiagramLayout },
  ): Promise<void> {
    const before = this.diagram();
    if (!before || !this.canEdit()) return;
    this.diagram.set({ ...before, ...change }); // optimistic: redraw at once
    void this.renderNow();
    try {
      await this.api.update(before.id, change);
    } catch (error) {
      this.diagram.update(
        (current) =>
          current && { ...current, theme: before.theme, layout: before.layout },
      );
      void this.renderNow();
      this.toasts.error(
        apiErrorMessage(error, msg('Could not update the diagram.')),
      );
    }
  }

  async restore(): Promise<void> {
    const diagram = this.diagram();
    if (!diagram) return;
    try {
      const restored = await this.api.restore(diagram.id);
      this.adopt(restored);
      this.toasts.success(msg('Diagram restored'));
      // Out of the trash, it can be edited together again.
      this.startLive(restored);
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not restore the diagram.')),
      );
    }
  }
}
