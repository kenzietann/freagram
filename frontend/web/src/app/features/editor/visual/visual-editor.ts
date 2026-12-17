import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  type DiagramLayout,
  type ElementRef as DiagramRef,
  type Offset,
  parseFlowchart,
  readLayout,
  writeLayout,
  VISUALLY_EDITABLE_KINDS,
  type VisualAction,
  type VisualDocument,
  type VisualElement,
  elementOf,
  openVisualDocument,
  refKey,
  sameRef,
} from '@freagram/diagram-edit';
import {
  type DiagramIndex,
  arrangeFlowchart,
  indexDiagram,
  matchesSource,
  traceSelection,
} from '@freagram/diagram-render';
import { ToastService } from '../../../core/ui/toast';
import type { CanvasDrag, CanvasPick } from '../diagram-canvas';
import { EditorStore } from '../editor.store';
import { I18n, msg } from '../../../core/i18n/i18n.service';
import { SHORTCUTS, Shortcuts } from '../../../core/shortcuts/shortcuts';

/**
 * Whether the diagram can be edited on the canvas right now:
 *
 * - unsupported: this kind of diagram has no visual editing (yet)
 * - unreadable:  it has, but this source uses syntax beyond it
 * - readonly:    the person may look, not change (a viewer, a past version)
 * - busy:        the drawing is a moment behind the source, or the source
 *                has an error: wait, or fix it in the code
 * - ready
 */
export type VisualState =
  | 'unsupported'
  | 'unreadable'
  | 'readonly'
  | 'busy'
  | 'ready';

/** `data-visual-ref` on things drawn over the diagram that stand for a part of it. */
export const REF_ATTRIBUTE = 'data-visual-ref';
/** …and which of that part's elements it is a copy of (a number). */
export const PART_ATTRIBUTE = 'data-visual-part';

/** How far Shift and an arrow key move what is selected. */
const NUDGE = 10;

/** The shortcuts that work on the canvas (the view's are the canvas's own). */
const CANVAS_SHORTCUTS = SHORTCUTS.filter(
  (shortcut) => shortcut.group === 'canvas' || shortcut.group === 'shapes',
).map((shortcut) => shortcut.id);
/** What can be moved by hand, in a flowchart. */
const MOVABLE: ReadonlyArray<DiagramRef['type']> = ['node', 'edge', 'group'];

function refFromKey(key: string): DiagramRef | null {
  const colon = key.indexOf(':');
  if (colon <= 0) return null;
  return {
    type: key.slice(0, colon) as DiagramRef['type'],
    id: key.slice(colon + 1),
  };
}

/**
 * Editing the diagram on the canvas: what is selected, and turning what the
 * person does to it into changes of the source.
 *
 * It works on two readings of the same source that have to agree: the
 * editor's own (`VisualDocument`: "there is a node A…") and Mermaid's
 * drawing of it (`DiagramIndex`: "…and this is it"). Where they do not
 * agree, nothing is offered.
 */
@Injectable()
export class VisualEditor {
  private readonly t = inject(I18n).t;
  private readonly editor = inject(EditorStore);
  private readonly toasts = inject(ToastService);
  private readonly shortcuts = inject(Shortcuts);

  /** The source the drawing on the canvas was made from, read for editing. */
  readonly document = computed<VisualDocument | null>(() => {
    const code = this.editor.renderedCode();
    return code === null ? null : openVisualDocument(code);
  });

  /** Where each part of that document is in the drawing. */
  readonly index = computed<DiagramIndex | null>(() => {
    const document = this.document();
    const rendered = this.editor.rendered();
    if (!document || !rendered) return null;
    const index = indexDiagram(document.kind, rendered.svg);
    const refs = document.elements.map((element) => element.ref);
    return index && matchesSource(index, refs) ? index : null;
  });

  readonly state = computed<VisualState>(() => {
    if (!VISUALLY_EDITABLE_KINDS.includes(this.editor.kind())) {
      return 'unsupported';
    }
    // (Before anything else: somebody who may only look is never shown
    // tools, not even ones that are waiting for the drawing.)
    if (!this.editor.editable()) return 'readonly';
    const drawn = this.editor.renderedCode() !== null;
    const current =
      drawn &&
      !this.editor.renderError() &&
      this.editor.renderedCode() === this.editor.shownCode();
    if (!current) return 'busy';
    return this.index() ? 'ready' : 'unreadable';
  });
  readonly ready = computed(() => this.state() === 'ready');
  /**
   * The drawing is a moment behind the code, and nothing is wrong: what is
   * on the canvas was editable, and the new drawing is on its way.
   */
  readonly catchingUp = computed(
    () =>
      this.state() === 'busy' &&
      !this.editor.renderError() &&
      this.index() !== null,
  );
  /**
   * Whether the tools can be used. They can while the drawing catches up:
   * a change is then made to the code as it is, not as it was drawn —
   * tools that went dead for a moment after every change would be in the
   * way of anyone working quickly, or from the keyboard.
   */
  readonly usable = computed(() => this.ready() || this.catchingUp());

  private readonly picked = signal<DiagramRef[]>([]);
  /** What is selected, as far as it (still) exists. */
  readonly selection = computed<VisualElement[]>(() => {
    const document = this.document();
    // (Nothing is selected where nothing could be done with it.)
    if (!document || !this.index() || !this.editor.editable()) return [];
    return this.picked()
      .map((ref) => elementOf(document, ref))
      .filter((element): element is VisualElement => !!element);
  });
  /** The one selected element, if it is exactly one. */
  readonly selected = computed(() => {
    const selection = this.selection();
    return selection.length === 1 ? selection[0] : null;
  });

  /** The element whose text is being typed on the canvas. */
  readonly editing = signal<DiagramRef | null>(null);
  /** The element the caret in the code is on: pointed out, not selected. */
  readonly hinted = signal<DiagramRef | null>(null);
  /** What happened last, for screen readers. */
  readonly announcement = signal('');

  /** Where the selected element is written in the source. */
  readonly selectedSource = computed(() =>
    this.ready() ? (this.selected()?.source ?? null) : null,
  );

  /** Something just added, whose text is to be typed once it is drawn. */
  private pendingEdit: DiagramRef | null = null;

  /**
   * Counts the times the drawing was changed in place (while something is
   * dragged): whatever is drawn over it has to be measured again.
   */
  readonly redrawn = signal(0);
  /** What is being dragged, and the layout it started from. */
  private moving: { refs: DiagramRef[]; base: DiagramLayout } | null = null;

  /** Where things have been moved by hand, as the drawing shows it. */
  readonly layout = computed(() =>
    readLayout(this.editor.renderedCode() ?? ''),
  );
  /** Some of what is selected has been moved by hand. */
  readonly canResetPlace = computed(() => {
    const layout = this.layout();
    return this.movableSelection().some(
      (ref) =>
        this.nodesOf(ref).some((id) => id in layout.nodes) ||
        (ref.type === 'edge' && ref.id in layout.edges),
    );
  });

  constructor() {
    // What is selected is followed through the drawing: its lines and what
    // they lead to stay, the rest steps back.
    effect(() => {
      const index = this.index();
      const svg = this.editor.rendered()?.svg;
      const document = this.document();
      const selected = this.selected();
      if (!index || !svg || !document) return;
      traceSelection(svg, index, document.elements, selected?.ref ?? null);
    });

    effect(() => {
      const index = this.index();
      const state = this.state();
      untracked(() => {
        const editing = this.editing();
        // What was being renamed is gone, or nothing may be changed now.
        if (editing && (!index?.find(editing) || state === 'readonly')) {
          this.editing.set(null);
        }
        if (this.pendingEdit && state === 'ready' && index) {
          if (index.find(this.pendingEdit)) this.editing.set(this.pendingEdit);
          this.pendingEdit = null;
        }
      });
    });

    // The others see what is selected here (in their colour for this person).
    effect(() => {
      const refs = this.selection().map((element) => element.ref);
      untracked(() => this.editor.shareSelection(refs));
    });
  }

  // --- Selecting -------------------------------------------------------------------------
  /** A click on the canvas. */
  pick(pick: CanvasPick): void {
    const ref = this.refOf(pick);
    this.editing.set(null);
    if (!ref) {
      this.picked.set([]);
      return;
    }
    if (!pick.additive) {
      this.picked.set([ref]);
      return;
    }
    const others = this.picked().filter((other) => !sameRef(other, ref));
    this.picked.set(
      others.length === this.picked().length ? [...others, ref] : others,
    );
  }

  /** A double click: select it, and type its text. */
  open(pick: CanvasPick): void {
    const ref = this.refOf(pick);
    if (!ref) return;
    this.picked.set([ref]);
    this.editText(ref);
  }

  select(refs: readonly DiagramRef[]): void {
    this.editing.set(null);
    this.picked.set([...refs]);
  }

  /** The part of the diagram an element on the canvas stands for. */
  refAt(target: Element | null): DiagramRef | null {
    const index = this.index();
    if (!index || !target) return null;
    // Something drawn over the diagram on its behalf (an edge's hit area).
    const key = target
      .closest(`[${REF_ATTRIBUTE}]`)
      ?.getAttribute(REF_ATTRIBUTE);
    const ref = key ? refFromKey(key) : null;
    if (ref && index.find(ref)) return ref;
    return index.hit(target)?.ref ?? null;
  }

  /**
   * The parts of the diagram at a point of the window, the one on top
   * first.
   *
   * Thin lines have wide, invisible copies drawn over the whole diagram so
   * that they can be clicked at all. Such a copy counts for as much as the
   * line it stands for: a note drawn over a lifeline is still the note,
   * though the lifeline's copy lies on top of it.
   */
  refsAt(clientX: number, clientY: number): DiagramRef[] {
    const index = this.index();
    const page = globalThis.document;
    if (!index || typeof page.elementsFromPoint !== 'function') return [];

    const found: Array<{ ref: DiagramRef; drawn: Element; exact: boolean }> =
      [];
    for (const element of page.elementsFromPoint(clientX, clientY)) {
      const key = element.getAttribute(REF_ATTRIBUTE);
      if (key !== null) {
        const ref = refFromKey(key);
        const located = ref ? index.find(ref) : null;
        const part = Number(element.getAttribute(PART_ATTRIBUTE) ?? 0);
        const drawn = located?.parts[part] ?? located?.shape;
        if (ref && drawn) found.push({ ref, drawn, exact: false });
        continue;
      }
      const located = index.hit(element);
      if (located) {
        found.push({ ref: located.ref, drawn: element, exact: true });
      }
    }
    // What is drawn later is drawn on top.
    found.sort((a, b) => {
      if (a.drawn === b.drawn) return Number(b.exact) - Number(a.exact);
      const order = a.drawn.compareDocumentPosition(b.drawn);
      return order & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1;
    });
    const refs: DiagramRef[] = [];
    for (const { ref } of found) {
      if (!refs.some((other) => sameRef(other, ref))) refs.push(ref);
    }
    return refs;
  }

  private refOf(pick: CanvasPick): DiagramRef | null {
    return this.refsAt(pick.x, pick.y)[0] ?? this.refAt(pick.target);
  }

  /** Points out the element written at a place in the source. */
  hintAt(offset: number | null): void {
    const document = this.document();
    if (offset === null || !document || !this.ready()) {
      this.hinted.set(null);
      return;
    }
    // The one written most narrowly around the caret.
    let best: VisualElement | null = null;
    for (const element of document.elements) {
      const source = element.source;
      if (!source || offset < source.from || offset > source.to) continue;
      if (
        !best?.source ||
        source.to - source.from < best.source.to - best.source.from
      ) {
        best = element;
      }
    }
    this.hinted.set(best?.ref ?? null);
  }

  // --- Moving by hand ------------------------------------------------------------------------
  /**
   * Whether what is at `target` on the canvas can be dragged somewhere else.
   * A line only once it is selected: lines are thin and run everywhere, so a
   * drag to move the view would otherwise keep catching one and bending it.
   */
  readonly canMove = (target: Element): boolean => {
    if (!this.ready() || this.document()?.kind !== 'flowchart') return false;
    const ref = this.refAt(target);
    if (!ref || !MOVABLE.includes(ref.type)) return false;
    return ref.type !== 'edge' || this.isSelected(ref);
  };

  /** What is selected that can be moved. */
  private movableSelection(): DiagramRef[] {
    if (this.document()?.kind !== 'flowchart') return [];
    return this.selection()
      .map((element) => element.ref)
      .filter((ref) => MOVABLE.includes(ref.type));
  }

  /** The nodes that move with something: itself, or what is in a group. */
  private nodesOf(ref: DiagramRef): string[] {
    if (ref.type === 'node') return [ref.id];
    if (ref.type !== 'group') return [];
    const model = parseFlowchart(this.editor.renderedCode() ?? '');
    if (!model) return [];
    const nodes = new Set<string>();
    const visit = (id: string) => {
      const subgraph = model.subgraphs.find((each) => each.id === id);
      if (!subgraph) {
        if (model.nodes.has(id)) nodes.add(id);
        return;
      }
      for (const owned of subgraph.owns) visit(owned);
    };
    visit(ref.id);
    return [...nodes];
  }

  /** `base`, with `refs` moved by (dx, dy). */
  private shifted(
    base: DiagramLayout,
    refs: readonly DiagramRef[],
    dx: number,
    dy: number,
  ): DiagramLayout {
    const nodes: Record<string, Offset> = { ...base.nodes };
    const edges: Record<string, Offset> = { ...base.edges };
    const by = ([x, y]: Offset = [0, 0]): Offset => [x + dx, y + dy];
    const seen = new Set<string>();
    for (const ref of refs) {
      if (ref.type === 'edge') edges[ref.id] = by(edges[ref.id]);
      for (const id of this.nodesOf(ref)) {
        if (seen.has(id)) continue;
        seen.add(id);
        nodes[id] = by(nodes[id]);
      }
    }
    return { nodes, edges };
  }

  /** Writes a layout into the source; what no longer exists is left out. */
  private commitLayout(layout: DiagramLayout, done: string): void {
    const document = this.document();
    if (!document) return;
    const exists = (type: DiagramRef['type'], id: string) =>
      !!elementOf(document, { type, id });
    const keep = (type: DiagramRef['type'], offsets: DiagramLayout['nodes']) =>
      Object.fromEntries(
        Object.entries(offsets).filter(([id]) => exists(type, id)),
      );
    const code = writeLayout(this.editor.shownCode(), {
      nodes: keep('node', layout.nodes),
      edges: keep('edge', layout.edges),
    });
    if (code === this.editor.shownCode()) return;
    this.editor.edit(code);
    void this.editor.renderNow();
    this.announce(done);
  }

  /** Shows `layout` on the drawing as it is, without changing the source. */
  private preview(layout: DiagramLayout, fit: boolean): void {
    const rendered = this.editor.rendered();
    const code = this.editor.renderedCode();
    if (!rendered || code === null) return;
    arrangeFlowchart(rendered.svg, code, layout, { fit });
    this.redrawn.update((count) => count + 1);
  }

  /** Something on the canvas is dragged to another place. */
  drag(drag: CanvasDrag): void {
    switch (drag.phase) {
      case 'start': {
        const ref = this.refOf({ ...drag, additive: false });
        if (!ref || !this.ready()) return;
        this.editing.set(null);
        if (!this.isSelected(ref)) this.picked.set([ref]);
        this.moving = { refs: this.movableSelection(), base: this.layout() };
        return;
      }
      case 'move':
        if (this.moving) {
          const { refs, base } = this.moving;
          this.preview(this.shifted(base, refs, drag.dx, drag.dy), false);
        }
        return;
      case 'end': {
        const moving = this.moving;
        this.moving = null;
        if (!moving) return;
        if (Math.hypot(drag.dx, drag.dy) < 1 || !this.usable()) {
          this.preview(moving.base, true);
          return;
        }
        this.commitLayout(
          this.shifted(moving.base, moving.refs, drag.dx, drag.dy),
          this.t('Moved'),
        );
        return;
      }
      case 'cancel':
        if (this.moving) this.preview(this.moving.base, true);
        this.moving = null;
        return;
    }
  }

  /** Moves what is selected by (dx, dy), from the keyboard. */
  nudge(dx: number, dy: number): boolean {
    const refs = this.movableSelection();
    if (refs.length === 0 || !this.ready()) return false;
    this.commitLayout(
      this.shifted(this.layout(), refs, dx, dy),
      this.t('Moved'),
    );
    return true;
  }

  /** Puts what is selected back where Mermaid draws it. */
  resetPlace(): void {
    const refs = this.movableSelection();
    if (refs.length === 0) return;
    const layout = this.layout();
    const nodes = { ...layout.nodes };
    const edges = { ...layout.edges };
    for (const ref of refs) {
      if (ref.type === 'edge') delete edges[ref.id];
      for (const id of this.nodesOf(ref)) delete nodes[id];
    }
    this.commitLayout({ nodes, edges }, this.t('Put back in place'));
  }

  // --- Changing ----------------------------------------------------------------------------
  /** How to call an element, in the person's language: `ノード “Start”`. */
  readonly nameOf = (element: VisualElement): string =>
    this.t(element.naming.named, element.naming.values);

  /** Carries out an action. False if it could not be (and says why). */
  run(action: VisualAction, done?: string): boolean {
    if (!this.usable()) return false;
    const document = this.ready()
      ? this.document()
      : openVisualDocument(this.editor.shownCode());
    if (!document) {
      // (Somebody is in the middle of typing something.)
      this.toasts.error(
        msg('The code is being changed right now. Try again in a moment.'),
      );
      return false;
    }
    const result = document.apply(action);
    if (!result.ok) {
      this.toasts.error(this.t(result.reason));
      return false;
    }
    this.editing.set(null);
    this.picked.set(result.select);
    this.pendingEdit = result.editText ?? null;
    if (result.code !== document.code) {
      this.editor.edit(result.code);
      // No need to wait as for typing: this is the whole change.
      void this.editor.renderNow();
    }
    if (done) this.announce(done);
    return true;
  }

  private announce(message: string): void {
    // The same words twice in a row would not be read out a second time.
    this.announcement.set(
      this.announcement() === message ? `${message}\u00a0` : message,
    );
  }

  /** Starts typing an element's text on the canvas. */
  editText(ref = this.selected()?.ref): void {
    const document = this.document();
    const element = ref && document ? elementOf(document, ref) : undefined;
    if (!element?.canEditText || !this.usable()) return;
    this.picked.set([element.ref]);
    this.editing.set(element.ref);
  }

  /** Ends typing; `text` is what was typed, or null to leave it as it was. */
  finishText(text: string | null): void {
    const ref = this.editing();
    const document = this.document();
    this.editing.set(null);
    if (!ref || text === null || !document) return;
    const element = elementOf(document, ref);
    const typed = text.replace(/\r\n?/g, '\n').trim();
    if (!element || typed === element.text.trim()) return;
    this.run(
      { type: 'setText', target: ref, text: typed },
      this.t('Text changed'),
    );
  }

  setVariant(variant: string, group?: string): void {
    const element = this.selected();
    if (!element) return;
    const options = group
      ? element.variantGroups?.find((entry) => entry.id === group)?.options
      : element.variants;
    const label = options?.find((entry) => entry.id === variant)?.label;
    this.run(
      {
        type: 'setVariant',
        target: element.ref,
        variant,
        ...(group && { group }),
      },
      this.t('Changed to {variant}', { variant: this.t(label ?? variant) }),
    );
  }

  /** Adds a member to what is selected: an attribute to an entity. */
  addMember(): void {
    const target = this.selected();
    if (!target?.canAddMember) return;
    this.run(
      { type: 'addMember', target: target.ref },
      this.t('Added an attribute'),
    );
  }

  /** Adds a node (or participant); connected from the selection if asked. */
  add(connected = false): void {
    const from = connected ? this.selected()?.ref : undefined;
    const what = this.document()?.addLabel ?? 'element';
    const [text, done] =
      what === 'participant'
        ? [msg('New participant'), msg('Added a participant')]
        : what === 'entity'
          ? [msg('New entity'), msg('Added an entity')]
          : [msg('New node'), msg('Added a node')];
    this.run(
      { type: 'add', ...(from && { from }), text: this.t(text) },
      this.t(done),
    );
  }

  connect(from: DiagramRef, to: DiagramRef): void {
    const what = this.document()?.connectionLabel ?? 'connection';
    const [text, done] =
      what === 'message'
        ? [msg('Message'), msg('Added a message')]
        : what === 'relationship'
          ? [msg('relates to'), msg('Added a relationship')]
          : [null, msg('Added an edge')];
    this.run(
      { type: 'connect', from, to, ...(text && { text: this.t(text) }) },
      this.t(done),
    );
  }

  delete(): void {
    const targets = this.selection().map((element) => element.ref);
    if (targets.length === 0) return;
    this.run(
      { type: 'delete', targets },
      targets.length === 1
        ? this.t('Deleted')
        : this.t('Deleted {n} things', { n: targets.length }),
    );
  }

  group(): void {
    const targets = this.selection()
      .filter((element) => element.canGroup)
      .map((element) => element.ref);
    if (targets.length === 0) return;
    this.run(
      { type: 'group', targets, text: this.t('Group') },
      this.t('Grouped'),
    );
  }

  ungroup(): void {
    const element = this.selected();
    if (!element?.canUngroup) return;
    this.run({ type: 'ungroup', target: element.ref }, this.t('Ungrouped'));
  }

  /**
   * A menu of the toolbar that a shortcut asked for ("connect to…", "shape").
   * The toolbar opens it; the number makes the same request twice a new one.
   */
  readonly menuRequest = signal<{
    menu: 'connect' | 'variant';
    n: number;
  } | null>(null);

  private requestMenu(menu: 'connect' | 'variant'): void {
    this.menuRequest.update((last) => ({ menu, n: (last?.n ?? 0) + 1 }));
  }

  /** Selects the next (or previous) element of the diagram, round and round. */
  private step(by: 1 | -1): boolean {
    const elements = this.document()?.elements ?? [];
    if (elements.length === 0) return false;
    const current = this.selected();
    const at = current
      ? elements.findIndex(
          (element) => refKey(element.ref) === refKey(current.ref),
        )
      : -1;
    const next =
      at === -1
        ? by === 1
          ? 0
          : elements.length - 1
        : (at + by + elements.length) % elements.length;
    this.select([elements[next].ref]);
    this.announcement.set(this.nameOf(elements[next]));
    return true;
  }

  /**
   * Keys pressed on the canvas. True if the key did something here.
   */
  onKey(event: KeyboardEvent): boolean {
    const id = this.shortcuts.match(event, CANVAS_SHORTCUTS);
    if (id) return this.runShortcut(id);

    // Keys that always do what they do, whatever the shortcuts say.
    if (event.metaKey || event.ctrlKey || event.altKey) return false;
    switch (event.key) {
      case 'Backspace':
      case 'Delete':
        return this.runShortcut('delete');
      case 'F2':
        return this.runShortcut('editText');
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown': {
        if (!event.shiftKey) return false;
        const step = {
          ArrowLeft: [-NUDGE, 0],
          ArrowRight: [NUDGE, 0],
          ArrowUp: [0, -NUDGE],
          ArrowDown: [0, NUDGE],
        }[event.key];
        return this.nudge(step[0], step[1]);
      }
      default:
        return false;
    }
  }

  /** Does what a shortcut stands for. True if it did something. */
  runShortcut(id: string): boolean {
    const usable = this.usable();
    const one = this.selected();
    if (id.startsWith('shape.')) {
      const variant = id.slice('shape.'.length);
      if (!usable || !one?.variants.some((entry) => entry.id === variant))
        return false;
      this.setVariant(variant);
      return true;
    }
    switch (id) {
      case 'add':
        if (!usable) return false;
        this.add();
        return true;
      case 'addConnected':
        if (!usable || one?.ref.type !== 'node' || !one.canConnect)
          return false;
        this.add(true);
        return true;
      case 'editText':
        if (!usable || !one?.canEditText) return false;
        this.editText();
        return true;
      case 'connect':
        if (!usable || !one?.canConnect) return false;
        this.requestMenu('connect');
        return true;
      case 'shapeMenu':
        if (!usable || !one?.variants.length) return false;
        this.requestMenu('variant');
        return true;
      case 'selectAll': {
        const elements = this.document()?.elements ?? [];
        if (elements.length === 0) return false;
        this.select(elements.map((element) => element.ref));
        this.announcement.set(this.t('{n} selected', { n: elements.length }));
        return true;
      }
      case 'selectNext':
        return this.step(1);
      case 'selectPrevious':
        return this.step(-1);
      case 'group': {
        const selection = this.selection();
        if (
          !usable ||
          !this.document()?.supportsGroups ||
          selection.length === 0 ||
          !selection.every((element) => element.canGroup)
        )
          return false;
        this.group();
        return true;
      }
      case 'ungroup':
        if (!usable || !one?.canUngroup) return false;
        this.ungroup();
        return true;
      case 'resetPlace':
        if (!usable || !this.canResetPlace()) return false;
        this.resetPlace();
        return true;
      case 'delete':
        if (!usable || this.selection().length === 0) return false;
        this.delete();
        return true;
      case 'deselect':
        if (this.picked().length === 0) return false;
        this.select([]);
        return true;
      default:
        return false;
    }
  }

  /** Whether an element is part of the selection. */
  isSelected(ref: DiagramRef): boolean {
    return this.picked().some((other) => refKey(other) === refKey(ref));
  }
}
