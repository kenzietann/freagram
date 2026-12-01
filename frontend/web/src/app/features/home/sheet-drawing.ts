import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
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
import type { DiagramError } from '@freagram/shared';
import {
  MermaidRenderer,
  type RenderedDiagram,
} from '../../core/mermaid/mermaid-renderer';
import { ThemeService } from '../../core/theme/theme.service';
import { I18n } from '../../core/i18n/i18n.service';

/** What became of the last attempt to draw the code. */
export type DrawingOutcome =
  | { ok: true }
  | { ok: false; error: DiagramError | null };

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DESCRIBED =
  'The diagram the code draws: an order is paid, packed and handed to the courier';
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** A revision cloud: scallops all the way round a box. */
export function cloudPath(width: number, height: number): string {
  const across = Math.max(3, Math.round(width / 26));
  const down = Math.max(2, Math.round(height / 26));
  const stepX = width / across;
  const stepY = height / down;
  const arc = (step: number, dx: number, dy: number) =>
    `a${(step * 0.62).toFixed(2)} ${(step * 0.62).toFixed(2)} 0 0 1 ${dx.toFixed(2)} ${dy.toFixed(2)}`;
  return [
    'M0 0',
    ...Array.from({ length: across }, () => arc(stepX, stepX, 0)),
    ...Array.from({ length: down }, () => arc(stepY, 0, stepY)),
    ...Array.from({ length: across }, () => arc(stepX, -stepX, 0)),
    ...Array.from({ length: down }, () => arc(stepY, 0, -stepY)),
    'z',
  ].join('');
}

/**
 * The drawing of the homepage's sheet: made by the app's own renderer from
 * the code next to it, under the overlays of the two who are working on it.
 * What the agent changed is clouded in red, as a revision is on a drawing.
 */
@Component({
  selector: 'fg-sheet-drawing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="glow" aria-hidden="true"></span>
    <div class="overlay overlay--person" aria-hidden="true">
      <span class="tab fg-lettering">{{ t('Grace · layer 2') }}</span>
    </div>
    <div class="overlay overlay--agent" aria-hidden="true">
      <span class="tab fg-lettering">{{ t('Agent · layer 3') }}</span>
      <span class="pins"><i></i><i></i><i></i><i></i></span>
    </div>
    <div class="canvas" [class.is-drawn]="drawn()" [class.is-stale]="stale()">
      <div #drawing class="canvas__drawing"></div>
      @if (cloud(); as box) {
        <svg
          class="cloud"
          aria-hidden="true"
          focusable="false"
          [style.left.px]="box.x"
          [style.top.px]="box.y"
          [attr.width]="box.width"
          [attr.height]="box.height"
          [attr.viewBox]="'0 0 ' + box.width + ' ' + box.height"
        >
          <path class="cloud__line" pathLength="1" [attr.d]="cloudLine()" />
          <g [attr.transform]="'translate(' + (box.width - 4) + ' -6)'">
            <path class="cloud__delta" d="M0 -14 14 10H-14z" />
            <text class="cloud__rev" y="6">{{ rev() }}</text>
          </g>
        </svg>
      }
    </div>
  `,
  styleUrl: './sheet-drawing.scss',
})
export class SheetDrawing {
  protected readonly t = inject(I18n).t;
  /** The Mermaid code to draw. */
  readonly code = input.required<string>();
  /** Names of the nodes to mark: what the reader points at in the code. */
  readonly marked = input<readonly string[]>([]);
  /** The node the agent changed, and the revision that was. */
  readonly clouded = input('ship');
  readonly rev = input(7);
  /** True for the code the page came with: its drawing has a description. */
  readonly described = input(true);

  readonly outcome = output<DrawingOutcome>();

  private readonly renderer = inject(MermaidRenderer);
  private readonly theme = inject(ThemeService);
  private readonly drawing =
    viewChild.required<ElementRef<HTMLElement>>('drawing');

  protected readonly drawn = signal(false);
  /** The code does not draw: what is shown is the last drawing that did. */
  protected readonly stale = signal(false);
  protected readonly cloud = signal<Box | null>(null);
  protected readonly cloudLine = computed(() => {
    const box = this.cloud();
    return box ? cloudPath(box.width, box.height) : '';
  });

  private attempt = 0;
  private firstDrawing = true;

  constructor() {
    // Drawn again when the code changes, and when the page changes between
    // light and dark: a blueline on the one, a blueprint on the other.
    effect(() => {
      const code = this.code();
      const dark = this.theme.resolved() === 'dark';
      untracked(() => void this.draw(code, dark));
    });
    effect(() => {
      const names = this.marked();
      this.drawn();
      untracked(() => this.mark(names));
    });

    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.placeCloud());
      observer.observe(this.drawing().nativeElement);
      this.stopObserving = () => observer.disconnect();
    });
    inject(DestroyRef).onDestroy(() => this.stopObserving());
  }

  private stopObserving: () => void = () => undefined;

  private async draw(code: string, dark: boolean): Promise<void> {
    const attempt = ++this.attempt;
    let outcome;
    try {
      outcome = await this.renderer.render(code, {
        theme: dark ? 'blueprint' : 'blueline',
        layout: 'elk',
      });
    } catch {
      // Without the drawing the page still says everything in words.
      if (attempt === this.attempt)
        this.outcome.emit({ ok: false, error: null });
      return;
    }
    // Somebody typed on, or the page changed colour, while this was drawn.
    if (attempt !== this.attempt) return;
    if (!outcome.ok) {
      this.stale.set(this.drawn());
      this.outcome.emit({ ok: false, error: outcome.error });
      return;
    }
    this.show(outcome);
    this.stale.set(false);
    this.outcome.emit({ ok: true });
  }

  private show(diagram: RenderedDiagram): void {
    const svg = diagram.svg;
    svg.setAttribute('role', 'img');
    svg.setAttribute(
      'aria-label',
      this.described() ? DESCRIBED : 'The diagram the code draws',
    );
    // As large as its place on the sheet allows (the styles limit its height
    // where the place has one), but a small drawing is not blown up beyond
    // recognition.
    svg.style.maxWidth = '100%';
    svg.style.width = `${Math.round(diagram.width * 1.3)}px`;
    svg.style.height = 'auto';
    this.drawing().nativeElement.replaceChildren(svg);
    this.drawn.set(true);
    this.inkIn(svg, this.firstDrawing);
    this.firstDrawing = false;
    this.placeCloud();
  }

  /**
   * The drawing is drawn: its lines run from their start to their end, its
   * shapes come up one after the other. Slowly the first time, quickly when
   * the reader is typing.
   */
  private inkIn(svg: SVGSVGElement, first: boolean): void {
    if (prefersReducedMotion() || typeof svg.animate !== 'function') return;
    const pace = first ? 1 : 0.4;
    const shapes = svg.querySelectorAll<SVGGElement>(
      'g.node, g.cluster, g.edgeLabel',
    );
    if (shapes.length === 0) {
      svg.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 320 * pace,
        easing: EASE,
      });
      return;
    }
    shapes.forEach((shape, index) => {
      shape.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 360 * pace,
        delay: (120 + index * 70) * pace,
        easing: EASE,
        fill: 'backwards',
      });
    });
    const lines = svg.querySelectorAll<SVGPathElement>(
      '.edgePaths path, path.flowchart-link',
    );
    lines.forEach((line, index) => {
      const length =
        typeof line.getTotalLength === 'function' ? line.getTotalLength() : 0;
      if (!length) return;
      const dashes = line.style.strokeDasharray;
      line.style.strokeDasharray = String(length);
      const drawing = line.animate(
        [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
        {
          duration: 620 * pace,
          delay: (260 + index * 90) * pace,
          easing: EASE,
          fill: 'backwards',
        },
      );
      const restore = () => (line.style.strokeDasharray = dashes);
      drawing.finished.then(restore, restore);
    });
  }

  /** Marks, on the drawing, the nodes with these names. */
  private mark(names: readonly string[]): void {
    const host = this.drawing().nativeElement;
    for (const node of host.querySelectorAll('.is-marked')) {
      node.classList.remove('is-marked');
    }
    for (const name of names) {
      this.node(name)?.classList.add('is-marked');
    }
  }

  /** Mermaid names a flowchart's node `flowchart-<name>-<number>`. */
  private node(name: string): SVGGElement | null {
    const host = this.drawing().nativeElement;
    for (const node of host.querySelectorAll<SVGGElement>('g.node')) {
      if (node.id.replace(/^.*?flowchart-/, '').replace(/-\d+$/, '') === name) {
        return node;
      }
    }
    return null;
  }

  /** Puts the revision cloud round the node the agent changed. */
  private placeCloud(): void {
    const node = this.node(this.clouded());
    const host = this.drawing().nativeElement;
    if (!node || typeof node.getBoundingClientRect !== 'function') {
      this.cloud.set(null);
      return;
    }
    const around = node.getBoundingClientRect();
    // (The cloud is placed in the canvas, which the drawing fills.)
    const frame = (host.parentElement ?? host).getBoundingClientRect();
    if (around.width === 0 || frame.width === 0) {
      this.cloud.set(null);
      return;
    }
    const margin = 14;
    // (Where the canvas is panned sideways, the cloud moves with the drawing.)
    const panned = host.parentElement?.scrollLeft ?? 0;
    this.cloud.set({
      x: Math.round(around.left - frame.left + panned - margin),
      y: Math.round(around.top - frame.top - margin),
      width: Math.round(around.width + margin * 2),
      height: Math.round(around.height + margin * 2),
    });
  }
}
