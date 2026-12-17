import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Maximize, Minimize, Minus, Plus, Scan } from 'lucide';
import type { RenderedDiagram } from '../../core/mermaid/mermaid-renderer';
import { Icon } from '../../core/ui/icon';
import { I18n } from '../../core/i18n/i18n.service';
import { Shortcuts } from '../../core/shortcuts/shortcuts';

const VIEW_SHORTCUTS = [
  'zoomIn',
  'zoomOut',
  'fit',
  'actualSize',
  'fullscreen',
] as const;

/**
 * Small enough that a diagram of hundreds of steps in one long chain (tens
 * of thousands of pixels) can still be seen whole.
 */
const MIN_SCALE = 0.01;
const MAX_SCALE = 8;
/** Space kept free around a diagram that is fitted to the canvas. */
const FIT_PADDING = 48;
/** Fitting never blows a small diagram up beyond this. */
const MAX_FIT_SCALE = 1.5;
/** A canvas narrower than this is a phone's (or a very narrow panel). */
const NARROW_CANVAS = 480;
/**
 * On a narrow canvas a diagram is not first shown smaller than this: a wide
 * one fitted whole would be a strip too small to read.
 */
const READABLE_SCALE = 0.6;
const BUTTON_ZOOM_STEP = 1.25;
const KEY_PAN_STEP = 60;
const BASE_GRID = 20;
/**
 * Zoomed out this far, lines keep their thickness on screen (see
 * `_parts.scss`), so that the shape of a big diagram stays readable.
 */
const FAR_SCALE = 0.75;

/** How long the view rests before it is drawn sharp at its new size. */
const SETTLE_MS = 160;

/** A press that moves less than this is a click, not a drag. */
const CLICK_SLOP = 4;

/** Something on the canvas was clicked (not dragged). */
export interface CanvasPick {
  /** What was under the pointer when it went down. */
  target: Element;
  /** Where that was, in the window. */
  x: number;
  y: number;
  /** Shift (or Ctrl/⌘) was held: "this one as well". */
  additive: boolean;
}

/** Something on the diagram being dragged to another place. */
export interface CanvasDrag {
  phase: 'start' | 'move' | 'end' | 'cancel';
  /** What was under the pointer when it went down. */
  target: Element;
  /** Where that was, in the window. */
  x: number;
  y: number;
  /** How far it has been dragged, in the diagram's own pixels. */
  dx: number;
  dy: number;
}

/** Where the drawing starts (its viewBox origin), to keep it still across renders. */
function originOf(svg: SVGSVGElement): { x: number; y: number } {
  const [x, y] = (svg.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * The drawing surface: a dotted grid on which the rendered diagram can be
 * panned (drag, arrow keys) and zoomed (wheel, pinch, buttons, + and −).
 *
 * Until the user moves the view themselves, the diagram stays fitted to the
 * canvas — also while it grows as they type. After that the view is theirs
 * and re-rendering never moves it.
 */
@Component({
  selector: 'fg-diagram-canvas',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-dark]': 'dark()',
    '[class.is-far]': 'scale() < FAR_SCALE',
    '[style.--_surface]': 'background()',
  },
  templateUrl: './diagram-canvas.html',
  styleUrl: './diagram-canvas.scss',
})
export class DiagramCanvas {
  protected readonly t = inject(I18n).t;
  protected readonly shortcuts = inject(Shortcuts);
  /** The last successful render. */
  readonly diagram = input<RenderedDiagram | null>(null);
  /** Whether the diagram theme is a dark one (decides the surface colours). */
  readonly dark = input(false);
  /** Surface colour the diagram theme is designed for. */
  readonly background = input('#ffffff');
  /** The source currently has an error: what is shown is the last good render. */
  readonly stale = input(false);
  readonly busy = input(false);

  /** A click on the canvas — on the diagram, or beside it. */
  readonly picked = output<CanvasPick>();
  /** A double click. */
  readonly opened = output<CanvasPick>();
  /**
   * Whether what is at `target` can be dragged to another place. If it
   * can, a drag that starts on it moves it (`dragged`) instead of the view.
   */
  readonly movable = input<((target: Element) => boolean) | null>(null);
  readonly dragged = output<CanvasDrag>();
  /**
   * Where the mouse is over the drawing, in the drawing's own units (its
   * viewBox) — the same for everybody who has it open. Null when it leaves.
   */
  readonly pointed = output<{ x: number; y: number } | null>();

  protected readonly icons = {
    zoomOut: Minus,
    zoomIn: Plus,
    fit: Scan,
    enterFullscreen: Maximize,
    exitFullscreen: Minimize,
  };

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly viewport =
    viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly surface =
    viewChild.required<ElementRef<HTMLElement>>('surface');

  protected readonly FAR_SCALE = FAR_SCALE;
  protected readonly scale = signal(1);
  /** How far the diagram is zoomed in: 1 is actual size. */
  readonly zoom = this.scale.asReadonly();
  protected readonly x = signal(0);
  protected readonly y = signal(0);
  /** Button and keyboard zooms glide; wheel and drag follow the hand exactly. */
  protected readonly animating = signal(false);
  protected readonly panning = signal(false);
  protected readonly fullscreen = signal(false);

  protected readonly transform = computed(
    () => `translate(${this.x()}px, ${this.y()}px) scale(${this.scale()})`,
  );
  /**
   * The view is on the move (panned, zoomed) right now. Only then is the
   * diagram kept as one picture for the browser to shift and stretch; once
   * it rests the browser draws it afresh at its size, so that text and
   * lines are sharp at any zoom, not a stretched picture of themselves.
   */
  protected readonly moving = signal(false);
  private movingTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly percent = computed(() => Math.round(this.scale() * 100));
  /** Grid spacing follows the zoom but never gets too dense or too sparse. */
  protected readonly grid = computed(() => {
    let size = BASE_GRID * this.scale();
    while (size < 12) size *= 2;
    while (size > 48) size /= 2;
    return size;
  });

  private readonly injector = inject(Injector);
  private autoFit = true;
  /** Somebody asked for the whole diagram ("Fit"): from then on, that is it. */
  private wholeAsked = false;
  private viewportSize = { width: 0, height: 0 };
  private readonly pointers = new Map<number, { x: number; y: number }>();
  /** The press that may turn out to be a click. */
  private press: { x: number; y: number; target: Element } | null = null;
  /** Something on the diagram that the pressed pointer may move. */
  private grab: {
    target: Element;
    x: number;
    y: number;
    moving: boolean;
    last: { dx: number; dy: number };
  } | null = null;
  /** Where the drawing shown last started. */
  private origin: { x: number; y: number } | null = null;
  /** What the last click was on. */
  private lastClicked: Element | null = null;
  private animationTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const destroyRef = inject(DestroyRef);

    effect(() => {
      this.transform();
      untracked(() => {
        this.moving.set(true);
        clearTimeout(this.movingTimer);
        this.movingTimer = setTimeout(() => this.moving.set(false), SETTLE_MS);
      });
    });
    destroyRef.onDestroy(() => clearTimeout(this.movingTimer));

    afterNextRender(() => {
      const element = this.viewport().nativeElement;
      const observer = new ResizeObserver(([entry]) => {
        this.viewportSize = {
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        };
        if (this.autoFit) this.applyFit(false);
      });
      observer.observe(element);
      const onFullscreenChange = () =>
        this.fullscreen.set(
          document.fullscreenElement === this.host.nativeElement,
        );
      document.addEventListener('fullscreenchange', onFullscreenChange);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        document.removeEventListener('fullscreenchange', onFullscreenChange);
        clearTimeout(this.animationTimer);
      });
    });

    // Show each new render; keep it fitted while the view is still automatic.
    effect(() => {
      const diagram = this.diagram();
      untracked(() => {
        const surface = this.surface().nativeElement;
        if (!diagram) {
          surface.replaceChildren();
          this.origin = null;
          return;
        }
        // A drawing that grew to the left or upwards (something was moved
        // there) stays where it was on the screen.
        const origin = originOf(diagram.svg);
        const previous = this.origin;
        if (previous && !this.autoFit) {
          const scale = this.scale();
          this.x.update((x) => x + (origin.x - previous.x) * scale);
          this.y.update((y) => y + (origin.y - previous.y) * scale);
        }
        this.origin = origin;
        surface.replaceChildren(diagram.svg);
        if (this.autoFit) this.applyFit(false);
      });
    });
  }

  // --- Commands (toolbar buttons, keyboard, parent component) -----------------
  /** Puts the keyboard on the canvas: its keys work from then on. */
  focus(): void {
    this.viewport().nativeElement.focus({ preventScroll: true });
  }

  /**
   * For when something on the canvas that had the focus may be about to
   * go (a tool for what has just been deleted): once the page has been
   * drawn again, the canvas takes the focus if nothing has it any more.
   */
  keepFocus(): void {
    afterNextRender(
      () => {
        const active = document.activeElement;
        if (!active || active === document.body) this.focus();
      },
      { injector: this.injector },
    );
  }

  zoomIn(): void {
    this.zoomAtCentre(BUTTON_ZOOM_STEP);
  }

  zoomOut(): void {
    this.zoomAtCentre(1 / BUTTON_ZOOM_STEP);
  }

  /** Fits the whole diagram into view and keeps it fitted. */
  fit(): void {
    this.autoFit = true;
    this.wholeAsked = true;
    this.applyFit(true);
  }

  /**
   * Brings what the elements draw (inside the diagram) into view, as large
   * as fits. The view stays where it is put, as after zooming by hand.
   */
  fitTo(elements: readonly Element[]): void {
    const diagram = this.diagram();
    const { width, height } = this.viewportSize;
    if (!diagram || !elements.length || width <= 0 || height <= 0) return;
    const origin = diagram.svg.getBoundingClientRect();
    if (origin.width <= 0) return;
    // As drawn now, which may be part way through a glide.
    const scale = origin.width / diagram.width;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const element of elements) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      left = Math.min(left, (box.left - origin.left) / scale);
      top = Math.min(top, (box.top - origin.top) / scale);
      right = Math.max(right, (box.right - origin.left) / scale);
      bottom = Math.max(bottom, (box.bottom - origin.top) / scale);
    }
    if (!Number.isFinite(left)) return;
    const box = { width: right - left, height: bottom - top };
    const next = clamp(
      Math.min(
        Math.max(1, width - FIT_PADDING * 2) / Math.max(1, box.width),
        Math.max(1, height - FIT_PADDING * 2) / Math.max(1, box.height),
      ),
      MIN_SCALE,
      MAX_FIT_SCALE,
    );
    this.autoFit = false;
    this.glide();
    this.scale.set(next);
    this.x.set((width - box.width * next) / 2 - left * next);
    this.y.set((height - box.height * next) / 2 - top * next);
  }

  /**
   * Brings what the elements draw into the middle of the view, at the zoom
   * it has — unless all of it is in view already.
   */
  reveal(elements: readonly Element[]): void {
    const diagram = this.diagram();
    if (!diagram || !elements.length) return;
    // (Measured now: the canvas may have just been narrowed by a side panel.)
    const viewport = this.viewport().nativeElement.getBoundingClientRect();
    const { width, height } = viewport;
    if (width <= 0 || height <= 0) return;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const element of elements) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      left = Math.min(left, box.left - viewport.left);
      top = Math.min(top, box.top - viewport.top);
      right = Math.max(right, box.right - viewport.left);
      bottom = Math.max(bottom, box.bottom - viewport.top);
    }
    if (!Number.isFinite(left)) return;
    const margin = FIT_PADDING;
    if (
      left >= margin &&
      top >= margin &&
      right <= width - margin &&
      bottom <= height - margin
    ) {
      return;
    }
    this.autoFit = false;
    this.glide();
    this.x.update((x) => x + width / 2 - (left + right) / 2);
    this.y.update((y) => y + height / 2 - (top + bottom) / 2);
  }

  /** Whether the canvas fills the screen. */
  readonly isFullscreen = computed(() => this.fullscreen());

  /** 100 %, centred. */
  actualSize(): void {
    const diagram = this.diagram();
    if (!diagram) return;
    this.autoFit = false;
    this.glide();
    this.scale.set(1);
    this.x.set((this.viewportSize.width - diagram.width) / 2);
    this.y.set((this.viewportSize.height - diagram.height) / 2);
  }

  async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await this.host.nativeElement.requestFullscreen();
    } catch {
      // Fullscreen can be refused (iframe policy, older browsers): stay as is.
    }
  }

  // --- Pointer: drag to pan, two fingers to pinch-zoom -------------------------
  protected onPointerDown(event: PointerEvent): void {
    // Primary or middle button only; right click keeps its context menu.
    if (
      event.pointerType === 'mouse' &&
      event.button !== 0 &&
      event.button !== 1
    )
      return;
    // Controls drawn on the canvas (handles, a text field) are their own.
    if (this.isOwnControl(event.target)) return;
    this.viewport().nativeElement.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.press =
      this.pointers.size === 1 && event.target instanceof Element
        ? { x: event.clientX, y: event.clientY, target: event.target }
        : null;
    const movable = this.movable();
    if (this.press && movable?.(this.press.target)) {
      this.grab = { ...this.press, moving: false, last: { dx: 0, dy: 0 } };
      this.animating.set(false);
      return;
    }
    this.cancelGrab();
    this.panning.set(true);
    this.animating.set(false);
  }

  private isOwnControl(target: EventTarget | null): boolean {
    return target instanceof Element && !!target.closest('[data-canvas-ui]');
  }

  protected onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'mouse') this.point(event);
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;
    const current = { x: event.clientX, y: event.clientY };
    if (
      this.press &&
      Math.hypot(current.x - this.press.x, current.y - this.press.y) >
        CLICK_SLOP
    ) {
      this.press = null;
    }

    const grab = this.grab;
    if (grab && this.pointers.size === 1) {
      this.pointers.set(event.pointerId, current);
      if (!grab.moving && this.press) return;
      const scale = this.scale() || 1;
      const drag = {
        target: grab.target,
        x: grab.x,
        y: grab.y,
        dx: (current.x - grab.x) / scale,
        dy: (current.y - grab.y) / scale,
      };
      if (!grab.moving) {
        grab.moving = true;
        this.autoFit = false;
        this.dragged.emit({ ...drag, phase: 'start' });
      }
      grab.last = { dx: drag.dx, dy: drag.dy };
      this.dragged.emit({ ...drag, phase: 'move' });
      return;
    }
    if (grab) this.cancelGrab();

    if (this.pointers.size === 1) {
      const dx = current.x - previous.x;
      const dy = current.y - previous.y;
      if (dx !== 0 || dy !== 0) {
        this.autoFit = false;
        this.x.update((x) => x + dx);
        this.y.update((y) => y + dy);
      }
    } else if (this.pointers.size === 2) {
      const [otherId] = [...this.pointers.keys()].filter(
        (id) => id !== event.pointerId,
      );
      const other = this.pointers.get(otherId);
      if (other) {
        const before = Math.hypot(previous.x - other.x, previous.y - other.y);
        const after = Math.hypot(current.x - other.x, current.y - other.y);
        if (before > 0 && after > 0) {
          this.autoFit = false;
          this.zoomAt(
            (current.x + other.x) / 2,
            (current.y + other.y) / 2,
            after / before,
          );
        }
      }
    }
    this.pointers.set(event.pointerId, current);
  }

  protected onPointerUp(event: PointerEvent): void {
    const press = this.pointers.has(event.pointerId) ? this.press : null;
    const grab = this.grab;
    this.grab = null;
    if (grab?.moving) {
      this.release(event);
      this.dragged.emit({
        phase: 'end',
        target: grab.target,
        x: grab.x,
        y: grab.y,
        ...grab.last,
      });
      return;
    }
    this.release(event);
    // Pressed and let go in one place: a click on whatever is there.
    if (press) {
      this.lastClicked = press.target;
      this.picked.emit({
        target: press.target,
        x: press.x,
        y: press.y,
        additive: event.shiftKey || event.metaKey || event.ctrlKey,
      });
    }
  }

  /** Where the mouse is on the drawing, for the others to see. */
  private point(event: PointerEvent): void {
    const svg = this.diagram()?.svg;
    // (Not where there is no layout, as in tests: nothing to share then.)
    const matrix =
      svg?.isConnected && typeof svg.getScreenCTM === 'function'
        ? svg.getScreenCTM()
        : null;
    if (!matrix) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    this.pointed.emit({ x: at.x, y: at.y });
  }

  protected onPointerLeave(): void {
    this.pointed.emit(null);
  }

  protected onPointerCancel(event: PointerEvent): void {
    this.cancelGrab();
    this.release(event);
  }

  /** A drag of something on the diagram ends without moving it. */
  private cancelGrab(): void {
    const grab = this.grab;
    this.grab = null;
    if (grab?.moving) {
      this.dragged.emit({
        phase: 'cancel',
        target: grab.target,
        x: grab.x,
        y: grab.y,
        dx: 0,
        dy: 0,
      });
    }
  }

  private release(event: PointerEvent): void {
    this.pointers.delete(event.pointerId);
    this.press = null;
    const element = this.viewport().nativeElement;
    if (element.hasPointerCapture(event.pointerId)) {
      element.releasePointerCapture(event.pointerId);
    }
    if (this.pointers.size === 0) this.panning.set(false);
  }

  protected onDoubleClick(event: MouseEvent): void {
    if (this.isOwnControl(event.target)) return;
    // While the canvas holds the pointer (it does, to pan), the browser
    // reports the canvas itself as what was double-clicked. What was under
    // the pointer is what the second click was on.
    const target = this.lastClicked ?? event.target;
    if (target instanceof Element) {
      this.opened.emit({
        target,
        x: event.clientX,
        y: event.clientY,
        additive: false,
      });
    }
  }

  // --- Wheel: zoom towards the cursor (trackpad pinch arrives as ctrl+wheel) ---
  protected onWheel(event: WheelEvent): void {
    event.preventDefault();
    if (!this.diagram()) return;
    // Lines → pixels for mice that report whole lines.
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    const sensitivity = event.ctrlKey ? 0.01 : 0.0018;
    this.autoFit = false;
    this.animating.set(false);
    this.zoomAt(event.clientX, event.clientY, Math.exp(-delta * sensitivity));
  }

  // --- Keyboard (when the canvas has focus) --------------------------------------
  protected onKeyDown(event: KeyboardEvent): void {
    // Keys pressed in something on the canvas (a text field, a button)
    // are meant for that.
    if (event.target !== this.viewport().nativeElement) return;
    const view = this.shortcuts.match(event, VIEW_SHORTCUTS);
    if (view) {
      switch (view) {
        case 'zoomIn':
          this.zoomIn();
          break;
        case 'zoomOut':
          this.zoomOut();
          break;
        case 'fit':
          this.fit();
          break;
        case 'actualSize':
          this.actualSize();
          break;
        case 'fullscreen':
          void this.toggleFullscreen();
          break;
      }
      event.preventDefault();
      return;
    }
    // The arrows pan; Shift and an arrow moves what is selected (the
    // visual editor's).
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
      return;
    const pan = (dx: number, dy: number) => {
      this.autoFit = false;
      this.glide();
      this.x.update((x) => x + dx);
      this.y.update((y) => y + dy);
    };
    switch (event.key) {
      case 'ArrowLeft':
        pan(KEY_PAN_STEP, 0);
        break;
      case 'ArrowRight':
        pan(-KEY_PAN_STEP, 0);
        break;
      case 'ArrowUp':
        pan(0, KEY_PAN_STEP);
        break;
      case 'ArrowDown':
        pan(0, -KEY_PAN_STEP);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  // --- Maths ---------------------------------------------------------------------------
  private zoomAtCentre(factor: number): void {
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    this.autoFit = false;
    this.glide();
    this.zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  }

  /** Scales by `factor`, keeping the point under (clientX, clientY) fixed. */
  private zoomAt(clientX: number, clientY: number, factor: number): void {
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const current = this.scale();
    const next = clamp(current * factor, MIN_SCALE, MAX_SCALE);
    if (next === current) return;
    const ratio = next / current;
    this.x.update((x) => px - (px - x) * ratio);
    this.y.update((y) => py - (py - y) * ratio);
    this.scale.set(next);
  }

  private applyFit(animate: boolean): void {
    const diagram = this.diagram();
    const { width, height } = this.viewportSize;
    if (!diagram || width <= 0 || height <= 0) return;
    const available = {
      width: Math.max(1, width - FIT_PADDING * 2),
      height: Math.max(1, height - FIT_PADDING * 2),
    };
    const scale = clamp(
      Math.min(
        available.width / diagram.width,
        available.height / diagram.height,
      ),
      MIN_SCALE,
      MAX_FIT_SCALE,
    );
    if (animate) this.glide();
    // A phone: fitted whole, a wide diagram would be too small to read. Until
    // somebody asks for the whole of it, it is shown from where it starts,
    // large enough to read, and moved with a finger from there.
    if (!this.wholeAsked && width < NARROW_CANVAS && scale < READABLE_SCALE) {
      const shown = diagram.height * READABLE_SCALE;
      this.scale.set(READABLE_SCALE);
      this.x.set(FIT_PADDING / 2);
      this.y.set(shown < height ? (height - shown) / 2 : FIT_PADDING / 2);
      return;
    }
    this.scale.set(scale);
    this.x.set((width - diagram.width * scale) / 2);
    this.y.set((height - diagram.height * scale) / 2);
  }

  /** Turns the CSS transition on for one move. */
  private glide(): void {
    this.animating.set(true);
    clearTimeout(this.animationTimer);
    this.animationTimer = setTimeout(() => this.animating.set(false), 220);
  }
}
