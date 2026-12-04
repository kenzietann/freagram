import {
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  type DiagramParts,
  type FlowModel,
  flowParts,
  parseFlowchart,
  partAt,
  partCode,
} from '@freagram/diagram-edit';
import { focusPart, indexDiagram } from '@freagram/diagram-render';
import type { DiagramStyle } from '@freagram/shared';
import {
  MermaidRenderer,
  type RenderedDiagram,
} from '../../../core/mermaid/mermaid-renderer';
import type { CanvasPick, DiagramCanvas } from '../diagram-canvas';

/**
 * - whole: the whole diagram, the part looked at (if any) lit, the rest faded
 * - solo:  the part looked at, drawn on its own
 */
export type PartsMode = 'whole' | 'solo';

export interface PartsSource {
  /** The diagram's source. */
  code: () => string | null;
  /** The whole diagram, as drawn. */
  rendered: () => RenderedDiagram | null;
  /** How a part drawn on its own is to look. */
  style: () => DiagramStyle;
}

/**
 * Looking at a big flowchart one part (one `subgraph`) at a time: which
 * part, and whether it is lit inside the whole diagram or drawn on its own.
 * Made by a page, in its injection context.
 */
export class PartsView {
  private readonly renderer = inject(MermaidRenderer);

  readonly model = computed<FlowModel | null>(() => {
    const code = this.source.code();
    return code ? parseFlowchart(code) : null;
  });
  readonly parts = computed<DiagramParts | null>(() => {
    const model = this.model();
    return model ? flowParts(model) : null;
  });
  readonly list = computed(() => this.parts()?.parts ?? []);
  /** Worth offering: there is more than one thing to look at. */
  readonly available = computed(() => this.list().length > 0);

  private readonly chosen = signal<string | null>(null);
  private readonly chosenMode = signal<PartsMode>('whole');
  /** How a part is to be shown once one is looked at. */
  readonly preferredMode = this.chosenMode.asReadonly();

  /** The part looked at, if it is (still) in the diagram. */
  readonly selected = computed(() => {
    const id = this.chosen();
    return id && this.parts()?.get(id) ? id : null;
  });
  readonly mode = computed<PartsMode>(() =>
    this.selected() ? this.chosenMode() : 'whole',
  );
  readonly selectedPart = computed(() => {
    const id = this.selected();
    return id ? (this.parts()?.get(id) ?? null) : null;
  });

  /**
   * Shown one after another, as slides: the whole diagram, then each part
   * in the order it is written (a part before the parts inside it).
   */
  readonly presenting = signal(false);
  readonly steps = computed<(string | null)[]>(() => [
    null,
    ...this.list().map((part) => part.id),
  ]);
  /** Which slide is shown (0: the whole diagram). */
  readonly step = computed(() =>
    Math.max(0, this.steps().indexOf(this.selected())),
  );

  private readonly soloDrawing = signal<RenderedDiagram | null>(null);
  readonly soloBusy = signal(false);
  readonly soloFailed = signal(false);

  /** What the canvas is to show. */
  readonly shown = computed(() =>
    this.mode() === 'solo' ? this.soloDrawing() : this.source.rendered(),
  );
  readonly busy = computed(() => this.mode() === 'solo' && this.soloBusy());

  private readonly wholeIndex = computed(() => {
    const rendered = this.source.rendered();
    return rendered && this.model()
      ? indexDiagram('flowchart', rendered.svg)
      : null;
  });

  constructor(private readonly source: PartsSource) {
    // Light the part looked at inside the whole diagram.
    effect(() => {
      const rendered = this.source.rendered();
      const index = this.wholeIndex();
      const model = this.model();
      const parts = this.parts();
      if (!rendered || !index || !model || !parts) return;
      focusPart(
        rendered.svg,
        index,
        model,
        parts,
        this.mode() === 'whole' ? this.selected() : null,
      );
    });

    // Draw the part on its own when it is to be shown so.
    let sequence = 0;
    effect(() => {
      const model = this.model();
      const id = this.selected();
      const solo = this.mode() === 'solo';
      const style = this.source.style();
      const run = ++sequence;
      if (!solo || !model || !id) {
        untracked(() => {
          this.soloDrawing.set(null);
          this.soloBusy.set(false);
          this.soloFailed.set(false);
        });
        return;
      }
      const code = partCode(model, id);
      if (!code) return;
      untracked(() => {
        this.soloBusy.set(true);
        this.soloFailed.set(false);
      });
      void this.renderer.render(code, style).then((outcome) => {
        if (run !== sequence) return;
        this.soloBusy.set(false);
        if (outcome.ok) {
          this.soloDrawing.set(outcome);
        } else {
          this.soloDrawing.set(null);
          this.soloFailed.set(true);
        }
      });
    });
    inject(DestroyRef).onDestroy(() => (sequence = -1));
  }

  select(id: string | null, mode?: PartsMode): void {
    this.chosen.set(id);
    if (mode) this.chosenMode.set(mode);
    // Back on the whole diagram, parts are lit again next time; but a
    // presentation keeps showing them as chosen.
    else if (!id && !untracked(this.presenting)) this.chosenMode.set('whole');
  }

  setMode(mode: PartsMode): void {
    this.chosenMode.set(mode);
  }

  /** Starts showing the parts one by one, from the whole diagram. */
  present(): void {
    if (!this.available()) return;
    this.chosen.set(null);
    this.presenting.set(true);
  }

  stopPresenting(): void {
    this.presenting.set(false);
  }

  /** Shows a slide, keeping how parts are shown (lit, or on their own). */
  goTo(step: number): void {
    const steps = this.steps();
    const index = Math.min(steps.length - 1, Math.max(0, step));
    this.chosen.set(steps[index] ?? null);
  }

  next(): void {
    this.goTo(this.step() + 1);
  }

  previous(): void {
    this.goTo(this.step() - 1);
  }

  /**
   * A click on the canvas. On the whole diagram it looks at the part of
   * what was clicked (or at none, on the background); on a part drawn on
   * its own, a click on what lies outside it goes there.
   * True if it changed what is looked at.
   */
  pick(pick: CanvasPick): boolean {
    const model = this.model();
    const parts = this.parts();
    const shown = this.shown();
    if (!model || !parts || !shown) return false;
    const index = indexDiagram('flowchart', shown.svg);
    const ref = index?.hit(pick.target)?.ref ?? null;

    if (this.mode() === 'solo') {
      const current = this.selected();
      if (!ref || !current || (ref.type !== 'node' && ref.type !== 'group')) {
        return false;
      }
      if (ref.type === 'node' && parts.contains(current, ref.id)) return false;
      const next = parts.partOf(ref.id);
      if (next === current) return false;
      if (next) this.select(next, 'solo');
      else this.select(null);
      return true;
    }

    const next = ref ? partAt(model, parts, ref) : null;
    if (next === this.selected()) return false;
    this.select(next);
    return true;
  }
}

/**
 * Keeps the address (`?part=<id>&view=solo`) and what is looked at in step,
 * so that a link leads straight to one part. In an injection context.
 */
export function linkPartsToAddress(
  view: PartsView,
  part: () => string | undefined,
  mode: () => string | undefined,
): void {
  const router = inject(Router);
  effect(() => {
    const id = part() ?? null;
    const solo: PartsMode = mode() === 'solo' ? 'solo' : 'whole';
    // (Without a part, how parts are shown is left as it is.)
    untracked(() => view.select(id, id ? solo : undefined));
  });
  effect(() => {
    const id = view.selected();
    const solo = view.mode() === 'solo' ? 'solo' : undefined;
    // Not before the diagram is there: until then no part is known.
    if (!view.available()) return;
    untracked(() => {
      if ((part() ?? null) === id && mode() === solo) return;
      void router.navigate([], {
        queryParams: { part: id ?? undefined, view: solo },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  });
}

/** Shows all of the drawing whenever another one takes the canvas. */
export function fitOnSwitch(
  view: PartsView,
  canvas: () => DiagramCanvas | undefined,
): void {
  let shown: string | null = null;
  effect(() => {
    const key =
      view.mode() === 'solo' ? `solo:${view.selected() ?? ''}` : 'whole';
    if (shown !== null && shown !== key) untracked(() => canvas()?.fit());
    shown = key;
  });
}
