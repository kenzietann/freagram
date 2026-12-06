import {
  CdkMenu,
  CdkMenuGroup,
  CdkMenuItem,
  CdkMenuItemRadio,
  CdkMenuTrigger,
} from '@angular/cdk/menu';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import {
  DIAGRAM_KIND_LABELS,
  DIAGRAM_LAYOUTS,
  DIAGRAM_THEMES,
  DIAGRAM_THEME_META,
  type DiagramLayout,
  FLOW_DIRECTIONS,
  FLOW_DIRECTION_LABELS,
  type FlowDirection,
  MAX_TITLE_LENGTH,
} from '@freagram/shared';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Copy,
  Download,
  Eraser,
  FileText,
  History,
  Image as ImageIcon,
  Moon,
  Palette,
  Spline,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Share2,
  TriangleAlert,
  Users,
  X,
  MessageSquare,
} from 'lucide';
import type { ExportFormat } from '../../core/export/export.service';
import { Icon } from '../../core/ui/icon';
import { KIND_ICONS } from '../../core/ui/kind-icon';
import { Logo } from '../../core/ui/logo';
import { ThemeService } from '../../core/theme/theme.service';
import { ToastService } from '../../core/ui/toast';
import { UserMenu } from '../../layout/user-menu';
import { CodeEditor } from './codemirror/code-editor';
import { type CanvasPick, DiagramCanvas } from './diagram-canvas';
import { partCode } from '@freagram/diagram-edit';
import { PartsPanel } from './parts/parts-panel';
import { PartsPresenter } from './parts/parts-presenter';
import { PartsSplitter } from './parts/split-parts';
import { VersionChanges } from './version-changes';
import { PartsView, fitOnSwitch, linkPartsToAddress } from './parts/parts-view';
import { EditorStore } from './editor.store';
import { ShareDialogService } from '../share/share-dialog';
import { ExportDialogService } from './export-dialog';
import { HistoryPanel } from './history-panel';
import { HistoryStore } from './history.store';
import { CommentPins } from './comments/comment-pins';
import { CommentsPanel } from './comments/comments-panel';
import { CommentsStore } from './comments/comments.store';
import { Presence } from './presence';
import { SaveStatus } from './save-status';
import {
  type Command,
  CommandRegistry,
  shortcut,
} from '../../core/ui/command-palette';
import { AssistantBar } from './assistant/assistant-bar';
import { AssistantStore } from './assistant/assistant.store';
import { VisualEditor } from './visual/visual-editor';
import { VisualLayer } from './visual/visual-layer';
import { VisualToolbar } from './visual/visual-toolbar';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LocalDatePipe } from '../../core/i18n/local-date.pipe';
import { Shortcuts, isTyping } from '../../core/shortcuts/shortcuts';

const WIDTH_KEY = 'freagram.editor.codeWidth';
const COLLAPSED_KEY = 'freagram.editor.codeCollapsed';
const DEFAULT_CODE_WIDTH = 460;
const MIN_CODE_WIDTH = 260;
/** The canvas always keeps at least this much room. */
const MIN_CANVAS_WIDTH = 320;
const KEYBOARD_RESIZE_STEP = 24;

const LAYOUT_LABELS: Record<DiagramLayout, string> = {
  elk: 'ELK',
  dagre: 'Dagre',
};
const LAYOUT_HINTS: Record<DiagramLayout, string> = {
  elk: msg('ELK: orthogonal routing, tidier for larger graphs'),
  dagre: msg('Dagre: the classic Mermaid layout'),
};
const DIRECTION_ICONS = {
  TB: ArrowDown,
  LR: ArrowRight,
  BT: ArrowUp,
  RL: ArrowLeft,
};

function readNumber(key: string, fallback: number): number {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  } catch {
    return fallback;
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The layout just will not be remembered.
  }
}

/** The diagram editor: Mermaid source on the left, live canvas on the right. */
@Component({
  selector: 'fg-editor-page',
  imports: [
    RouterLink,
    Icon,
    Logo,
    UserMenu,
    CodeEditor,
    DiagramCanvas,
    PartsPanel,
    PartsPresenter,
    SaveStatus,
    HistoryPanel,
    CommentsPanel,
    CommentPins,
    Presence,
    AssistantBar,
    VisualLayer,
    VisualToolbar,
    LocalDatePipe,
    CdkMenu,
    CdkMenuGroup,
    CdkMenuItem,
    CdkMenuItemRadio,
    CdkMenuTrigger,
  ],
  providers: [
    EditorStore,
    HistoryStore,
    VisualEditor,
    AssistantStore,
    CommentsStore,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './editor.page.html',
  styleUrl: './editor.page.scss',
})
export class EditorPage {
  protected readonly t = inject(I18n).t;
  /** From the `/d/:id` route parameter. */
  readonly id = input.required<string>();
  /** `?part=<id>&view=solo`: see PartsView. */
  readonly part = input<string>();
  readonly view = input<string>();
  /** `?comment=<thread id>`: the thread a mention email points to. */
  readonly comment = input<string>();

  protected readonly store = inject(EditorStore);
  protected readonly history = inject(HistoryStore);
  protected readonly comments = inject(CommentsStore);
  protected readonly visual = inject(VisualEditor);
  protected readonly assistant = inject(AssistantStore);
  protected readonly pageTheme = inject(ThemeService);
  private readonly documentTitle = inject(Title);
  private readonly exportDialog = inject(ExportDialogService);
  private readonly shareDialog = inject(ShareDialogService);
  private readonly toasts = inject(ToastService);
  protected readonly shortcuts = inject(Shortcuts);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly workspace = viewChild<ElementRef<HTMLElement>>('workspace');
  private readonly codeEditor = viewChild(CodeEditor);
  private readonly canvas = viewChild(DiagramCanvas);

  /** One part of a big flowchart at a time (from the panel on the canvas). */
  protected readonly parts = new PartsView({
    // The code of the drawing, which may be behind what is being typed.
    code: () => this.store.renderedCode(),
    rendered: () => this.store.rendered(),
    style: () => ({
      theme: this.store.displayTheme(),
      layout: this.store.diagram()?.layout ?? 'dagre',
    }),
  });

  /** What has changed since the past version looked at (flowcharts). */
  protected readonly changes = new VersionChanges({
    previewCode: () => this.store.preview()?.code ?? null,
    currentCode: () => this.store.code(),
    rendered: () => this.store.rendered(),
    renderedCode: () => this.store.renderedCode(),
  });

  protected readonly icons = {
    share: Share2,
    people: Users,
    back: ArrowLeft,
    palette: Palette,
    chevron: ChevronDown,
    hideCode: PanelLeftClose,
    showCode: PanelLeftOpen,
    warning: TriangleAlert,
    restore: RotateCcw,
    history: History,
    sun: Sun,
    moon: Moon,
    export: Download,
    vector: Spline,
    image: ImageIcon,
    document: FileText,
    copy: Copy,
    comments: MessageSquare,
    close: X,
    clear: Eraser,
  };
  protected readonly maxTitleLength = MAX_TITLE_LENGTH;
  protected readonly kindIcons = KIND_ICONS;
  protected readonly kindLabels = DIAGRAM_KIND_LABELS;

  protected readonly themeGroups = [
    {
      label: msg('Freagram'),
      themes: DIAGRAM_THEMES.filter(
        (id) => DIAGRAM_THEME_META[id].themeVariables,
      ).map((id) => DIAGRAM_THEME_META[id]),
    },
    {
      label: msg('Mermaid'),
      themes: DIAGRAM_THEMES.filter(
        (id) => !DIAGRAM_THEME_META[id].themeVariables,
      ).map((id) => DIAGRAM_THEME_META[id]),
    },
  ];
  protected readonly layouts = DIAGRAM_LAYOUTS.map((value) => ({
    value,
    label: LAYOUT_LABELS[value],
    hint: LAYOUT_HINTS[value],
  })).sort((a, b) => (a.value === 'elk' ? -1 : b.value === 'elk' ? 1 : 0));
  protected readonly directions = FLOW_DIRECTIONS.map((value) => ({
    value,
    label: FLOW_DIRECTION_LABELS[value],
    icon: DIRECTION_ICONS[value],
  }));

  // --- Code panel: width and visibility ------------------------------------------
  protected readonly codeWidth = signal(
    readNumber(WIDTH_KEY, DEFAULT_CODE_WIDTH),
  );
  protected readonly collapsed = signal(
    (() => {
      try {
        return localStorage.getItem(COLLAPSED_KEY) === 'true';
      } catch {
        return false;
      }
    })(),
  );
  protected readonly resizing = signal(false);
  protected readonly maxCodeWidth = signal(1200);

  /** Draft of the title while it is being typed. */
  protected readonly titleDraft = signal<string | null>(null);
  protected readonly title = computed(
    () => this.titleDraft() ?? this.store.diagram()?.title ?? '',
  );
  protected readonly errorExpanded = signal(false);

  constructor() {
    linkPartsToAddress(this.parts, this.part, this.view);
    fitOnSwitch(this.parts, this.canvas);
    effect(() => {
      const id = this.id();
      // Only the id is a reason to load again — not what loading touches.
      untracked(() => void this.store.load(id));
    });
    // A mention email points to one thread: show it once the diagram is here.
    effect(() => {
      const thread = this.comment();
      const loaded = this.store.diagram()?.id === this.id();
      if (thread && loaded) {
        untracked(() => this.comments.focusWhenLoaded(thread));
      }
    });
    // The thread pointed out comes into view on the canvas — measured once
    // the page is drawn, since opening the comments narrows the canvas.
    const injector = inject(Injector);
    effect(() => {
      const id = this.comments.focused();
      if (!id) return;
      afterNextRender(
        {
          read: () => {
            const entry = this.comments
              .placed()
              .find((one) => one.thread.id === id);
            const shape = entry?.place?.located.shape;
            if (shape) this.canvas()?.reveal([shape]);
          },
        },
        { injector },
      );
    });
    effect(() => {
      const title = this.store.diagram()?.title;
      if (title) this.documentTitle.setTitle(`${title} — Freagram`);
    });
    // What this page can do is on offer in the command palette while the
    // page is there.
    inject(DestroyRef).onDestroy(
      inject(CommandRegistry).provide(() => this.commands()),
    );
  }

  /** Everything the editor can do by name (Ctrl/⌘ + K). */
  private commands(): Command[] {
    const diagram = this.store.diagram();
    if (!diagram) return [];
    const canvas = this.canvas();
    const editable = this.store.editable();
    const list: Command[] = [];
    const add = (
      group: string,
      label: string,
      run: () => void,
      keys?: string,
    ) =>
      list.push({
        id: `editor:${group}:${label}`,
        group,
        label,
        run,
        ...(keys && { keys }),
      });

    if (editable) {
      add(
        msg('Diagram'),
        msg('Save now, as a version of its own'),
        () => void this.store.save({ checkpoint: true }),
        shortcut('S'),
      );
      add(
        msg('Diagram'),
        msg('Undo'),
        () => this.codeEditor()?.undo(),
        shortcut('Z'),
      );
      add(
        msg('Diagram'),
        msg('Redo'),
        () => this.codeEditor()?.redo(),
        shortcut('Z', true),
      );
    }
    add(
      'View',
      this.collapsed() ? 'Show the code panel' : 'Hide the code panel',
      () => this.toggleCode(),
      shortcut('\\'),
    );
    if (canvas) {
      add(msg('View'), msg('Zoom in'), () => canvas.zoomIn(), '+');
      add(msg('View'), msg('Zoom out'), () => canvas.zoomOut(), '−');
      add(
        msg('View'),
        msg('Fit the diagram to the screen'),
        () => canvas.fit(),
        '0',
      );
      add(
        msg('View'),
        msg('Show at actual size'),
        () => canvas.actualSize(),
        '1',
      );
      add(
        msg('View'),
        msg('Full screen'),
        () => void canvas.toggleFullscreen(),
        'F',
      );
      add(msg('View'), msg('Go to the canvas'), () => canvas.focus());
    }
    add(msg('View'), msg('Go to the code'), () => {
      if (this.collapsed()) this.toggleCode();
      setTimeout(() => this.codeEditor()?.focus());
    });
    add(
      msg('Diagram'),
      msg('Version history'),
      () => void this.history.toggle(),
    );

    if (this.store.rendered()) {
      add(msg('Export'), msg('Export as SVG'), () => this.export('svg'));
      add(msg('Export'), msg('Export as PNG'), () => this.export('png'));
      add(msg('Export'), msg('Export as PDF'), () => this.export('pdf'));
    }
    add(
      msg('Export'),
      msg('Copy the Mermaid code'),
      () => void this.copyCode(),
    );
    if (this.store.isOwner()) {
      add(msg('Diagram'), msg('Share…'), () => this.share());
    }

    if (editable && this.store.supportsLayout()) {
      add(
        msg('Layout'),
        msg('Lay out with ELK'),
        () => void this.store.setLayout('elk'),
      );
      add(
        msg('Layout'),
        msg('Lay out with Dagre'),
        () => void this.store.setLayout('dagre'),
      );
    }
    if (editable && this.store.direction() !== null) {
      const directions: Array<[FlowDirection, string]> = [
        ['TB', msg('Flow top to bottom')],
        ['LR', msg('Flow left to right')],
        ['BT', msg('Flow bottom to top')],
        ['RL', msg('Flow right to left')],
      ];
      for (const [direction, words] of directions) {
        add(msg('Layout'), words, () => this.setDirection(direction));
      }
    }

    if (this.assistant.available()) {
      add(msg('Assistant'), msg('Ask the assistant…'), () =>
        this.host.nativeElement
          .querySelector<HTMLElement>('#assistant-prompt')
          ?.focus(),
      );
      if (this.store.renderError()) {
        add(
          msg('Assistant'),
          msg('Fix the syntax error with AI'),
          () => void this.assistant.fix(),
        );
      }
    }
    if (this.visual.usable()) {
      const what = this.visual.document()?.addLabel;
      const label =
        what === 'participant'
          ? msg('Add a participant')
          : what === 'entity'
            ? msg('Add an entity')
            : msg('Add a node');
      add(msg('Diagram'), label, () => this.visual.add());
    }
    return list;
  }

  // --- Title ---------------------------------------------------------------------------
  protected commitTitle(input: HTMLInputElement): void {
    const draft = this.titleDraft();
    this.titleDraft.set(null);
    if (draft === null) return;
    if (draft.trim()) void this.store.rename(draft);
    else input.value = this.store.diagram()?.title ?? '';
  }

  protected cancelTitle(input: HTMLInputElement): void {
    this.titleDraft.set(null);
    input.value = this.store.diagram()?.title ?? '';
    input.blur();
  }

  /** Light or dark for the whole app; the canvas follows (see the store). */
  protected togglePageTheme(): void {
    this.pageTheme.set(this.pageTheme.resolved() === 'dark' ? 'light' : 'dark');
  }

  // --- Export -----------------------------------------------------------------------------
  /** Opens the export dialog for what is on the canvas right now. */
  private readonly splitter = inject(PartsSplitter);
  protected readonly splitting = signal(false);

  /** Makes a diagram of each part, in a new folder (see PartsSplitter). */
  protected async splitParts(): Promise<void> {
    const diagram = this.store.diagram();
    const model = this.parts.model();
    const parts = this.parts.parts();
    if (!diagram || !model || !parts || this.splitting()) return;
    this.splitting.set(true);
    try {
      // (The parts as written now, saved or not.)
      await this.splitter.split(diagram, model, parts);
    } finally {
      this.splitting.set(false);
    }
  }

  /**
   * A click on the canvas: the visual editor's, unless a part is drawn alone
   * or the parts are presented (there it goes to the part clicked).
   */
  protected pick(pick: CanvasPick): void {
    // Choosing what a new comment is about.
    if (this.comments.placeAt(pick.target)) return;
    if (this.parts.mode() === 'solo' || this.parts.presenting())
      this.parts.pick(pick);
    else this.visual.pick(pick);
  }

  /** Exports what is shown: the whole diagram, or the part drawn on its own. */
  protected export(format: ExportFormat): void {
    const diagram = this.store.diagram();
    const rendered = this.parts.shown();
    if (!diagram || !rendered) return;
    const part =
      this.parts.mode() === 'solo' ? this.parts.selectedPart() : null;
    const model = this.parts.model();
    const partSource = part && model ? partCode(model, part.id) : null;
    this.exportDialog.open({
      title: part ? `${diagram.title} — ${part.title}` : diagram.title,
      code: partSource ?? this.store.shownCode(),
      style: { theme: this.store.displayTheme(), layout: diagram.layout },
      rendered,
      format,
    });
  }

  /** Opens the dialog that manages who can open the diagram (owner only). */
  protected share(): void {
    const diagram = this.store.diagram();
    if (!diagram || !this.store.isOwner()) return;
    this.shareDialog.open({ diagramId: diagram.id, title: diagram.title });
  }

  protected async copyCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.store.shownCode());
      this.toasts.success(msg('Mermaid code copied'));
    } catch {
      this.toasts.error(
        msg('Could not copy. Select the code and copy it by hand.'),
      );
    }
  }

  protected setDirection(direction: FlowDirection): void {
    this.store.setDirection(direction);
  }

  protected goToError(): void {
    const error = this.store.renderError();
    if (!error || error.line === null) return;
    if (this.collapsed()) this.toggleCode();
    // Wait for the panel to be visible before focusing inside it.
    setTimeout(() =>
      this.codeEditor()?.goToLine(error.line ?? 1, error.column ?? 0),
    );
  }

  // --- Editing on the canvas ---------------------------------------------------------------
  /**
   * Keys pressed while the canvas has the focus — or one of the tools
   * above it, for the keys that mean nothing to a button.
   */
  /** The comments and the version history share the side of the page. */
  protected toggleComments(): void {
    if (!this.comments.open()) this.history.close();
    this.comments.toggle();
  }

  protected toggleHistory(): void {
    if (!this.history.open()) this.comments.close();
    void this.history.toggle();
  }

  protected onCanvasKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.comments.placing()) {
      event.preventDefault();
      this.comments.cancel();
      return;
    }
    // (A presentation is only looked at.)
    if (this.parts.presenting()) return;
    const target = event.target as Element;
    const onTool = !!target.closest('fg-visual-toolbar');
    if (!onTool && !target.classList.contains('viewport')) return;
    // Enter, Space, Escape and Tab are a button's own.
    if (onTool && ['Enter', ' ', 'Escape', 'Tab'].includes(event.key)) return;
    const mod = event.metaKey || event.ctrlKey;
    const letter = mod && !event.altKey ? event.key.toLowerCase() : '';
    if (letter === 'z' || letter === 'y') {
      // What was done on the canvas is undone where all edits are kept:
      // in the code editor's history.
      if (letter === 'y' || event.shiftKey) this.codeEditor()?.redo();
      else this.codeEditor()?.undo();
      // Somebody looking at the canvas sees the result there at once, not
      // after the pause that typing gets.
      void this.store.renderNow();
    } else if (this.parts.mode() === 'solo' || !this.visual.onKey(event)) {
      // (A part drawn on its own is only looked at.)
      return;
    }
    event.preventDefault();
    // (The tool that had the focus may have gone with what was selected.)
    if (onTool) this.canvas()?.keepFocus();
  }

  // --- Code panel ------------------------------------------------------------------------
  protected toggleCode(): void {
    this.collapsed.update((collapsed) => !collapsed);
    remember(COLLAPSED_KEY, String(this.collapsed()));
  }

  private limitWidth(width: number): number {
    const total = this.workspace()?.nativeElement.clientWidth ?? 1200;
    const max = Math.max(MIN_CODE_WIDTH, total - MIN_CANVAS_WIDTH);
    this.maxCodeWidth.set(max);
    return Math.round(Math.min(max, Math.max(MIN_CODE_WIDTH, width)));
  }

  private setWidth(width: number): void {
    this.codeWidth.set(this.limitWidth(width));
    remember(WIDTH_KEY, String(this.codeWidth()));
  }

  protected startResize(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    this.resizing.set(true);
  }

  protected resize(event: PointerEvent): void {
    if (!this.resizing()) return;
    const left =
      this.workspace()?.nativeElement.getBoundingClientRect().left ?? 0;
    this.setWidth(event.clientX - left);
  }

  protected endResize(event: PointerEvent): void {
    if (!this.resizing()) return;
    (event.target as HTMLElement).releasePointerCapture(event.pointerId);
    this.resizing.set(false);
  }

  protected resizeWithKeyboard(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowLeft':
        this.setWidth(this.codeWidth() - KEYBOARD_RESIZE_STEP);
        break;
      case 'ArrowRight':
        this.setWidth(this.codeWidth() + KEYBOARD_RESIZE_STEP);
        break;
      case 'Home':
        this.setWidth(MIN_CODE_WIDTH);
        break;
      case 'End':
        this.setWidth(Number.MAX_SAFE_INTEGER);
        break;
      case 'Enter':
        this.toggleCode();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  protected resetWidth(): void {
    this.setWidth(DEFAULT_CODE_WIDTH);
  }

  // --- Page-wide shortcuts (work while typing code too) ------------------------
  @HostListener('document:keydown', ['$event'])
  protected onKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    const id = this.shortcuts.match(event, [
      'save',
      'toggleCode',
      'clearAll',
      'history',
    ] as const);
    if (!id) return;
    // A plain key is a letter while typing.
    if (isTyping(event) && !(event.metaKey || event.ctrlKey || event.altKey))
      return;
    event.preventDefault();
    switch (id) {
      case 'save':
        void this.store.save({ checkpoint: true });
        break;
      case 'toggleCode':
        this.toggleCode();
        break;
      case 'clearAll':
        void this.store.clearAll();
        break;
      case 'history':
        if (this.store.canEdit() || this.store.diagram()?.deletedAt)
          this.history.toggle();
        break;
    }
  }

  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    // Edits that have not reached the server yet would be lost.
    if (this.store.canEdit() && this.store.hasUnsavedChanges())
      event.preventDefault();
  }

  @HostListener('window:resize')
  protected onWindowResize(): void {
    this.codeWidth.set(this.limitWidth(this.codeWidth()));
  }
}
