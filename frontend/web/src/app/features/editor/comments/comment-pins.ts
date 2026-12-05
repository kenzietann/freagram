import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  inject,
  signal,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n.service';
import { DiagramCanvas } from '../diagram-canvas';
import { EditorStore } from '../editor.store';
import { VisualEditor } from '../visual/visual-editor';
import { CommentsStore } from './comments.store';

interface Pin {
  id: string;
  number: number;
  /** Where its corner goes, in the diagram's own pixels. */
  x: number;
  y: number;
  focused: boolean;
  resolved: boolean;
  replies: number;
}

interface Outline {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Markers for the comment threads, each at the top right corner of the part
 * of the drawing it is about. Like the visual editor's marks it lives inside
 * the canvas's zoomed layer, so it stays on the diagram; the markers are
 * scaled back to keep one size on the screen.
 */
@Component({
  selector: 'fg-comment-pins',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (outline(); as box) {
      <div
        class="outline"
        aria-hidden="true"
        [style.left.px]="box.left"
        [style.top.px]="box.top"
        [style.width.px]="box.width"
        [style.height.px]="box.height"
      ></div>
    }
    @for (pin of pins(); track pin.id) {
      <button
        type="button"
        class="pin"
        [class.is-focused]="pin.focused"
        [class.is-resolved]="pin.resolved"
        [style.left.px]="pin.x"
        [style.top.px]="pin.y"
        [attr.aria-label]="
          t('Comment {n}, {replies} replies', {
            n: pin.number,
            replies: pin.replies,
          })
        "
        [attr.aria-pressed]="pin.focused"
        [title]="t('Comment {n}', { n: pin.number })"
        (pointerdown)="$event.stopPropagation()"
        (click)="comments.focus(pin.id)"
      >
        {{ pin.number }}
      </button>
    }
  `,
  styles: `
    :host {
      position: absolute;
      top: 0;
      left: 0;
      // Clicks go through to the diagram, except on the markers.
      pointer-events: none;
      --_unzoom: calc(1 / var(--_zoom, 1));
    }

    .pin {
      position: absolute;
      z-index: 4;
      display: grid;
      place-items: center;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      // A speech balloon: round, with its tail at the corner it points to.
      border: 2px solid var(--fg-surface);
      border-radius: 11px 11px 11px 2px;
      background: var(--fg-highlight);
      color: #1a1400;
      font-family: var(--fg-font-mono);
      font-size: 11px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1;
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
      cursor: pointer;
      pointer-events: auto;
      transform: translate(-2px, -100%) scale(var(--_unzoom));
      transform-origin: bottom left;
      transition: transform var(--fg-duration-fast) var(--fg-ease);

      &:hover {
        transform: translate(-2px, -100%) scale(calc(var(--_unzoom) * 1.12));
      }

      &:focus-visible {
        outline: 2px solid var(--fg-primary);
        outline-offset: 2px;
      }

      &.is-focused {
        background: var(--fg-primary);
        color: var(--fg-on-primary);
      }

      &.is-resolved:not(.is-focused) {
        opacity: 0.6;
      }
    }

    .outline {
      position: absolute;
      z-index: 3;
      margin: calc(-4px * var(--_unzoom));
      padding: calc(4px * var(--_unzoom));
      box-sizing: content-box;
      outline: calc(2px * var(--_unzoom)) dashed var(--fg-primary);
      border-radius: calc(4px * var(--_unzoom));
      pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
      .pin {
        transition: none;
      }
    }
  `,
})
export class CommentPins {
  protected readonly t = inject(I18n).t;
  protected readonly comments = inject(CommentsStore);
  private readonly editor = inject(EditorStore);
  private readonly visual = inject(VisualEditor);
  private readonly canvas = inject(DiagramCanvas);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly pins = signal<Pin[]>([]);
  protected readonly outline = signal<Outline | null>(null);

  constructor() {
    afterRenderEffect(() => {
      // (Read so that zooming, and a drawing changed in place, measure again.)
      this.canvas.zoom();
      this.visual.redrawn();
      this.editor.rendered();
      const focused = this.comments.focused();
      const entries = this.comments.pins();
      const pins: Pin[] = [];
      let outline: Outline | null = null;
      for (const entry of entries) {
        const box = this.boxOf(entry.place?.located.shape ?? null);
        if (!box) continue;
        pins.push({
          id: entry.thread.id,
          number: entry.number,
          x: box.left + box.width,
          y: box.top,
          focused: entry.thread.id === focused,
          resolved: entry.thread.resolvedAt !== null,
          replies: entry.thread.comments.length - 1,
        });
        if (entry.thread.id === focused) outline = box;
      }
      this.pins.set(pins);
      this.outline.set(outline);
    });
  }

  /** Where an element is drawn, in this layer's (unzoomed) pixels. */
  private boxOf(element: Element | null): Outline | null {
    if (!element?.isConnected) return null;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    const origin = this.host.nativeElement.getBoundingClientRect();
    const zoom = this.canvas.zoom() || 1;
    return {
      left: (rect.left - origin.left) / zoom,
      top: (rect.top - origin.top) / zoom,
      width: rect.width / zoom,
      height: rect.height / zoom,
    };
  }
}
