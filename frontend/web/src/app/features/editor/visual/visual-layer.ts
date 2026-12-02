import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  type ElementRef as DiagramRef,
  elementOf,
  refKey,
} from '@freagram/diagram-edit';
import type { DiagramIndex, LocatedElement } from '@freagram/diagram-render';
import { DiagramCanvas } from '../diagram-canvas';
import { EditorStore } from '../editor.store';
import { VisualEditor } from './visual-editor';
import { I18n } from '../../../core/i18n/i18n.service';

/** A rectangle in the diagram's own pixels (before zooming). */
interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A line of the drawing, copied so it can be highlighted or clicked. */
interface Stroke {
  /** Whose line it is. */
  key: string;
  /** Which of that element's parts it copies. */
  part: number;
  d: string;
  transform: string;
}

interface Geometry {
  /** Wide, invisible copies of thin lines: something to click. */
  hits: Stroke[];
  /** Lines that are selected or pointed out. */
  strokes: Array<Stroke & { hint: boolean }>;
  /** Boxes around what is selected or pointed out. */
  boxes: Array<Box & { key: string; hint: boolean }>;
  /** What the others have selected: in their colour, with their name. */
  others: Array<Box & { key: string; name: string; color: string }>;
  /** Where a new connection can be dragged from. */
  handles: Array<{ side: string; x: number; y: number }>;
  /** Where the text field for the element being renamed goes. */
  field: { x: number; y: number; text: string; name: string } | null;
}

const NOTHING: Geometry = {
  hits: [],
  strokes: [],
  boxes: [],
  others: [],
  handles: [],
  field: null,
};

const isLine = (element: Element) =>
  ['path', 'line', 'polyline'].includes(element.tagName.toLowerCase());

/**
 * What the visual editor draws over the diagram: outlines around what is
 * selected, handles to drag a connection from, the field a text is typed
 * in. It lives inside the canvas's zoomed and panned layer, so it stays on
 * the diagram; the controls themselves are scaled back to stay a constant
 * size on the screen.
 */
@Component({
  selector: 'fg-visual-layer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visual.index()) {
      @let shown = geometry();
      <svg #vectors class="vectors" aria-hidden="true">
        @for (stroke of shown.hits; track stroke.key + '#' + stroke.part) {
          <path
            class="hit"
            [attr.d]="stroke.d"
            [attr.transform]="stroke.transform"
            [attr.data-visual-ref]="stroke.key"
            [attr.data-visual-part]="stroke.part"
          />
        }
        @for (stroke of shown.strokes; track stroke.key) {
          <path
            class="stroke"
            [class.is-hint]="stroke.hint"
            [attr.d]="stroke.d"
            [attr.transform]="stroke.transform"
          />
        }
        @if (drag(); as line) {
          <line
            class="rubber"
            [attr.x1]="line.x1"
            [attr.y1]="line.y1"
            [attr.x2]="line.x2"
            [attr.y2]="line.y2"
          />
        }
      </svg>

      @for (other of shown.others; track other.key) {
        <div
          class="remote"
          aria-hidden="true"
          [style.--_who]="other.color"
          [style.left.px]="other.left"
          [style.top.px]="other.top"
          [style.width.px]="other.width"
          [style.height.px]="other.height"
        >
          <span class="remote__name">{{ other.name }}</span>
        </div>
      }

      @for (box of shown.boxes; track box.key) {
        <div
          class="outline"
          [class.is-hint]="box.hint"
          [class.is-target]="box.key === dropKey()"
          [style.left.px]="box.left"
          [style.top.px]="box.top"
          [style.width.px]="box.width"
          [style.height.px]="box.height"
        ></div>
      }

      @for (handle of shown.handles; track handle.side) {
        <!-- For the pointer only: the toolbar's "Connect to" does the same. -->
        <span
          class="handle"
          data-canvas-ui
          aria-hidden="true"
          [title]="t('Drag to connect')"
          [style.left.px]="handle.x"
          [style.top.px]="handle.y"
          (pointerdown)="startDrag($event)"
          (pointermove)="moveDrag($event)"
          (pointerup)="endDrag($event)"
          (pointercancel)="drag.set(null)"
        ></span>
      }

      @if (shown.field; as field) {
        <textarea
          #input
          class="field"
          data-canvas-ui
          spellcheck="false"
          autocomplete="off"
          [attr.aria-label]="t('Text of {name}', { name: field.name })"
          [style.left.px]="field.x"
          [style.top.px]="field.y"
          [rows]="rows()"
          [value]="field.text"
          (input)="rows.set(linesOf(input.value))"
          (keydown)="onFieldKey($event)"
          (blur)="visual.finishText(input.value)"
        ></textarea>
      }
    }
  `,
  styles: `
    :host {
      position: absolute;
      top: 0;
      left: 0;
      // Clicks go through to the diagram, except on what says otherwise.
      pointer-events: none;
      // Controls keep their size on screen however far the diagram is zoomed.
      --_unzoom: calc(1 / var(--_zoom, 1));
      // (The canvas says which colours stand out on this diagram's theme.)
      --_mark: var(--_accent, var(--fg-primary));
    }

    .vectors {
      position: absolute;
      top: 0;
      left: 0;
      width: 1px;
      height: 1px;
      // The host has no width of its own, and an svg squeezed to "100%" of
      // nothing is not painted at all.
      max-width: none;
      overflow: visible;
    }

    .hit {
      fill: none;
      stroke: transparent;
      stroke-width: 16px;
      vector-effect: non-scaling-stroke;
      pointer-events: stroke;
      cursor: pointer;
    }

    .stroke {
      fill: none;
      stroke: var(--_mark);
      stroke-width: 6px;
      stroke-linecap: round;
      stroke-opacity: 0.6;
      vector-effect: non-scaling-stroke;

      &.is-hint {
        stroke-width: 3px;
        stroke-dasharray: 4 4;
        stroke-opacity: 0.7;
      }
    }

    .rubber {
      stroke: var(--_mark);
      stroke-width: 2px;
      stroke-dasharray: 6 4;
      vector-effect: non-scaling-stroke;
    }

    .outline {
      position: absolute;
      box-sizing: content-box;
      margin: calc(-4px * var(--_unzoom));
      padding: calc(4px * var(--_unzoom));
      outline: calc(2px * var(--_unzoom)) solid var(--_mark);
      background: color-mix(in srgb, var(--_mark) 8%, transparent);

      &.is-hint {
        outline-style: dashed;
        background: none;
      }

      // Where a connection being dragged would land.
      &.is-target {
        outline-width: calc(3px * var(--_unzoom));
        background: color-mix(in srgb, var(--_mark) 18%, transparent);
      }
    }

    // Somebody else's selection: their colour, their name on a tab above.
    .remote {
      position: absolute;
      box-sizing: content-box;
      margin: calc(-7px * var(--_unzoom));
      padding: calc(7px * var(--_unzoom));
      outline: calc(3px * var(--_unzoom)) solid var(--_who);
      pointer-events: none;
      transition:
        left var(--fg-duration) var(--fg-ease),
        top var(--fg-duration) var(--fg-ease),
        width var(--fg-duration) var(--fg-ease),
        height var(--fg-duration) var(--fg-ease);
    }

    .remote__name {
      position: absolute;
      right: calc(-3px * var(--_unzoom));
      bottom: 100%;
      margin-bottom: calc(5px * var(--_unzoom));
      padding: 0 6px;
      background: var(--_who);
      color: #fff;
      font-family: var(--fg-font-sans);
      font-size: 12px;
      font-weight: 700;
      line-height: 20px;
      white-space: nowrap;
      transform: scale(var(--_unzoom));
      transform-origin: bottom right;
    }

    .handle {
      position: absolute;
      width: 14px;
      height: 14px;
      border: 2px solid var(--_mark);
      border-radius: var(--fg-radius-full);
      background: var(--_panel, var(--fg-surface));
      transform: translate(-50%, -50%) scale(var(--_unzoom));
      pointer-events: auto;
      cursor: crosshair;
      touch-action: none;
      transition: background-color var(--fg-duration-fast) var(--fg-ease);

      // A finger needs more than 14 pixels to land on.
      &::after {
        content: '';
        position: absolute;
        inset: -12px;
      }

      &:hover {
        background: var(--_mark);
      }
    }

    .field {
      position: absolute;
      width: 15rem;
      padding: var(--fg-space-2) var(--fg-space-3);
      border: 2px solid var(--_mark);
      border-radius: var(--fg-radius-md);
      background: var(--_panel, var(--fg-surface));
      color: var(--_ink, var(--fg-text));
      box-shadow: var(--fg-shadow-overlay);
      font: inherit;
      font-size: var(--fg-text-md, 0.9375rem);
      line-height: 1.4;
      text-align: center;
      resize: none;
      transform: translate(-50%, -50%) scale(var(--_unzoom));
      pointer-events: auto;

      &:focus {
        outline: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .handle {
        transition: none;
      }
    }
  `,
})
export class VisualLayer {
  protected readonly t = inject(I18n).t;
  protected readonly visual = inject(VisualEditor);
  private readonly canvas = inject(DiagramCanvas);
  private readonly editor = inject(EditorStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly vectors = viewChild<ElementRef<SVGSVGElement>>('vectors');
  private readonly field = viewChild<ElementRef<HTMLTextAreaElement>>('input');

  /** Measured after each render: it depends on where things were drawn. */
  protected readonly geometry = signal<Geometry>(NOTHING);
  protected readonly rows = signal(1);

  /** A connection being dragged from the selected element. */
  protected readonly drag = signal<{
    from: DiagramRef;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    over: DiagramRef | null;
  } | null>(null);
  private hits: {
    index: DiagramIndex;
    redrawn: number;
    strokes: Stroke[];
  } | null = null;
  /** What the dragged connection is over right now. */
  protected readonly dropKey = computed(() => {
    const over = this.drag()?.over;
    return over ? refKey(over) : null;
  });

  constructor() {
    afterRenderEffect(() => this.geometry.set(this.measure()));

    // The field for a text appears with the text selected, ready to be
    // typed over.
    effect(() => {
      const field = this.field()?.nativeElement;
      if (!field) return;
      this.rows.set(this.linesOf(field.value));
      field.focus({ preventScroll: true });
      field.select();
    });
  }

  protected linesOf(text: string): number {
    return Math.min(6, Math.max(1, text.split('\n').length));
  }

  protected onFieldKey(event: KeyboardEvent): void {
    const field = event.target as HTMLTextAreaElement;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.visual.finishText(null);
      this.focusCanvas();
    } else if (event.key === 'Enter' && !event.shiftKey) {
      // Enter is "done"; Shift+Enter starts a new line.
      event.preventDefault();
      this.visual.finishText(field.value);
      this.focusCanvas();
    }
  }

  /** Back to the canvas, so that its keys (Delete, Enter…) work at once. */
  private focusCanvas(): void {
    this.canvas.focus();
  }

  // --- Dragging a connection ----------------------------------------------------------
  protected startDrag(event: PointerEvent): void {
    const from = this.visual.selected();
    if (!from || event.button > 0) return;
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    const point = this.toDiagram(event.clientX, event.clientY);
    this.drag.set({
      from: from.ref,
      x1: point.x,
      y1: point.y,
      x2: point.x,
      y2: point.y,
      over: null,
    });
  }

  protected moveDrag(event: PointerEvent): void {
    const drag = this.drag();
    if (!drag) return;
    const point = this.toDiagram(event.clientX, event.clientY);
    this.drag.set({
      ...drag,
      x2: point.x,
      y2: point.y,
      over: this.connectableAt(event.clientX, event.clientY),
    });
  }

  protected endDrag(event: PointerEvent): void {
    const drag = this.drag();
    this.drag.set(null);
    if (!drag) return;
    const to = this.connectableAt(event.clientX, event.clientY);
    if (to) this.visual.connect(drag.from, to);
  }

  /** The part of the diagram at a point that a connection can go to. */
  private connectableAt(clientX: number, clientY: number): DiagramRef | null {
    const document = this.visual.document();
    if (!document) return null;
    return (
      this.visual
        .refsAt(clientX, clientY)
        .find((ref) => elementOf(document, ref)?.canConnect) ?? null
    );
  }

  // --- Measuring ------------------------------------------------------------------------
  private toDiagram(
    clientX: number,
    clientY: number,
  ): { x: number; y: number } {
    const origin = this.host.nativeElement.getBoundingClientRect();
    const zoom = this.canvas.zoom() || 1;
    return {
      x: (clientX - origin.left) / zoom,
      y: (clientY - origin.top) / zoom,
    };
  }

  private boxOf(elements: readonly Element[]): Box | null {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const element of elements) {
      const rect = element.getBoundingClientRect();
      left = Math.min(left, rect.left);
      top = Math.min(top, rect.top);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom);
    }
    if (!Number.isFinite(left)) return null;
    const start = this.toDiagram(left, top);
    const end = this.toDiagram(right, bottom);
    return {
      left: start.x,
      top: start.y,
      width: end.x - start.x,
      height: end.y - start.y,
    };
  }

  /**
   * A line of the drawing, as a path in this layer's own coordinates: the
   * element's outline, or another of its parts.
   */
  private strokeOf(
    located: LocatedElement,
    part = located.parts.indexOf(located.shape),
    toMine = this.toMine(),
  ): Stroke | null {
    const line = (part < 0 ? located.shape : located.parts[part]) as
      | SVGGraphicsElement
      | undefined;
    if (!line || !isLine(line) || !toMine) return null;
    // (No layout, no matrices: nothing to copy the line with.)
    if (typeof line.getScreenCTM !== 'function') return null;
    const d =
      line.tagName.toLowerCase() === 'line'
        ? `M${line.getAttribute('x1')},${line.getAttribute('y1')}` +
          `L${line.getAttribute('x2')},${line.getAttribute('y2')}`
        : line.getAttribute('d');
    const own = line.getScreenCTM();
    if (!d || !own) return null;
    const m = toMine.multiply(own);
    return {
      key: refKey(located.ref),
      part: Math.max(part, 0),
      d,
      transform: `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`,
    };
  }

  /**
   * From the screen into this layer's own coordinates. The same for every
   * line of a drawing: asked for once when all of them are copied.
   */
  private toMine(): DOMMatrix | null {
    const mine = this.vectors()?.nativeElement;
    if (!mine || typeof mine.getScreenCTM !== 'function') return null;
    return mine.getScreenCTM()?.inverse() ?? null;
  }

  private measure(): Geometry {
    const index = this.visual.index();
    const document = this.visual.document();
    // (Read so that zooming measures again: the numbers depend on it. So
    // they do on a drawing changed in place, while something is dragged.)
    this.canvas.zoom();
    const redrawn = this.visual.redrawn();
    if (!index || !document) return NOTHING;

    const selection = this.visual.selection();
    const editing = this.visual.editing();
    const hinted = this.visual.hinted();
    // (Also while a new drawing is on its way: see `VisualEditor.usable`.)
    const ready = this.visual.usable();
    const geometry: Geometry = {
      hits: [],
      strokes: [],
      boxes: [],
      others: [],
      handles: [],
      field: null,
    };

    // What the others have selected, around the shape (or a line's bounds).
    for (const { user, refs } of this.editor.remoteSelections()) {
      for (const ref of refs) {
        const key = `${user.id}:${ref.type}:${ref.id}`;
        if (geometry.others.some((other) => other.key === key)) continue;
        const located = index.find(ref as DiagramRef);
        const box = located ? this.boxOf([located.shape]) : null;
        if (box) {
          geometry.others.push({
            ...box,
            key,
            name: user.name,
            color: user.color,
          });
        }
      }
    }

    if (ready) {
      // The same for as long as the drawing is: they move and scale with it.
      if (
        this.hits?.index !== index ||
        this.hits.redrawn !== redrawn ||
        this.hits.strokes.length === 0
      ) {
        // Every thin line there is: an edge, a message's arrow, the
        // lifeline below a participant.
        const toMine = this.toMine();
        this.hits = {
          index,
          redrawn,
          strokes: index.elements
            .flatMap((located) =>
              located.parts.map((_, part) =>
                this.strokeOf(located, part, toMine),
              ),
            )
            .filter((stroke): stroke is Stroke => !!stroke),
        };
      }
      geometry.hits = this.hits.strokes;
    }

    const outline = (ref: DiagramRef, hint: boolean) => {
      const located = index.find(ref);
      if (!located) return;
      const stroke = this.strokeOf(located);
      if (stroke) {
        geometry.strokes.push({ ...stroke, hint });
        return;
      }
      const box = this.boxOf([located.shape]);
      if (box) geometry.boxes.push({ ...box, key: refKey(ref), hint });
    };
    for (const element of selection) outline(element.ref, false);
    if (
      hinted &&
      !selection.some((element) => refKey(element.ref) === refKey(hinted))
    ) {
      outline(hinted, true);
    }
    // While a connection is dragged, what it is over lights up.
    const over = this.drag()?.over;
    if (over && !geometry.boxes.some((box) => box.key === refKey(over))) {
      outline(over, false);
    }

    const single = selection.length === 1 ? selection[0] : null;
    const located = single ? index.find(single.ref) : null;
    if (ready && single?.canConnect && located && !editing) {
      const box = this.boxOf([located.shape]);
      if (box) {
        const { left, top, width, height } = box;
        geometry.handles = [
          { side: 'top', x: left + width / 2, y: top },
          { side: 'right', x: left + width, y: top + height / 2 },
          { side: 'bottom', x: left + width / 2, y: top + height },
          { side: 'left', x: left, y: top + height / 2 },
        ];
      }
    }

    const target = editing ? index.find(editing) : null;
    const element = editing ? elementOf(document, editing) : null;
    if (ready && target && element) {
      // Over the text, where there is one; else in the middle of the shape.
      const box = this.boxOf(
        target.labels.length > 0 && element.text
          ? target.labels
          : [target.shape],
      );
      if (box) {
        geometry.field = {
          x: box.left + box.width / 2,
          y: box.top + box.height / 2,
          text: element.text,
          name: element.name,
        };
      }
    }
    return geometry;
  }
}
