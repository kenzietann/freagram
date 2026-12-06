import type { DiagramKind } from '@freagram/shared';
import type { Range } from './text';

/**
 * What an editable thing in a diagram is. Flowcharts have nodes, edges and
 * groups (subgraphs); sequence diagrams have participants, messages and
 * notes; ER diagrams have entities (nodes), relationships (edges) and
 * the attributes of entities.
 */
export type ElementType =
  | 'node'
  | 'edge'
  | 'group'
  | 'participant'
  | 'message'
  | 'note'
  | 'attribute';

/**
 * Identifies one editable thing. The id is the one Mermaid itself uses for
 * the thing wherever it has one (a node's id, an edge's `L_a_b_0`), so that
 * it can be found again in the drawn diagram.
 */
export interface ElementRef {
  type: ElementType;
  id: string;
}

export function refKey(ref: ElementRef): string {
  return `${ref.type}:${ref.id}`;
}

export function sameRef(a: ElementRef | null, b: ElementRef | null): boolean {
  return !!a && !!b && a.type === b.type && a.id === b.id;
}

/** A way an element can look: a node's shape, an arrow's style… */
export interface Variant {
  id: string;
  label: string;
}

/**
 * One of several things to choose about an element's look, each in a menu
 * of its own: how many at either end of a relationship, and its line.
 */
export interface VariantGroup {
  id: string;
  /** What is chosen, for the menu's name: "Start", "Line"… */
  label: string;
  options: readonly Variant[];
  /** The option it has now, if any. */
  value: string | null;
}

/**
 * How to call an element, for translation: an English template with
 * `{placeholders}` (`Node “{text}”`) and what goes into them.
 */
export interface ElementNaming {
  named: string;
  values: Record<string, string>;
}

/** The English name and its template, for an element's description. */
export function naming(
  named: string,
  values: Record<string, string>,
): { name: string; naming: ElementNaming } {
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    flat[key] = value.replace(/\s+/g, ' ');
  }
  return {
    name: named.replace(
      /\{(\w+)\}/g,
      (whole, key: string) => flat[key] ?? whole,
    ),
    naming: { named, values: flat },
  };
}

/** One editable thing, as the visual editor sees it. */
export interface VisualElement {
  ref: ElementRef;
  /** What it says on the canvas (a node's label, a message's text…). */
  text: string;
  /** How to call it in menus and to screen readers: `Node “Start”`. */
  name: string;
  /** The same, to be translated. */
  naming: ElementNaming;
  /** Where it is written in the source, if in one place. */
  source: Range | null;
  /** Its current look, if `variants` offers a choice. */
  variant: string | null;
  /** The looks it could have instead. Empty if there is no choice. */
  variants: readonly Variant[];
  /**
   * Several independent choices about its look, instead of `variants`:
   * each is changed with `setVariant` and its `group`.
   */
  variantGroups?: readonly VariantGroup[];
  canEditText: boolean;
  /** Can be one end of a new connection (an edge, a message). */
  canConnect: boolean;
  /** Can be put into a group together with others. */
  canGroup: boolean;
  /** Is a group that can be dissolved, keeping what is in it. */
  canUngroup: boolean;
  /** Can be given a member: an attribute of an entity (`addMember`). */
  canAddMember?: boolean;
  /** For a connection: what it connects. */
  from?: ElementRef;
  to?: ElementRef;
}

/** A change to the diagram, made on the canvas. */
export type VisualAction =
  | { type: 'setText'; target: ElementRef; text: string }
  /** `group`: which of the element's `variantGroups` the choice is in. */
  | { type: 'setVariant'; target: ElementRef; variant: string; group?: string }
  /**
   * A new node or participant — connected from `from`, if given. `text` is
   * what it says at first (in the person's language): `New node` if not.
   */
  | { type: 'add'; from?: ElementRef; text?: string }
  /** `text`: what a new message says at first. */
  | { type: 'connect'; from: ElementRef; to: ElementRef; text?: string }
  | { type: 'delete'; targets: readonly ElementRef[] }
  /** `text`: the new group's title. */
  | { type: 'group'; targets: readonly ElementRef[]; text?: string }
  | { type: 'ungroup'; target: ElementRef }
  /** A new member of `target` (an entity's attribute); `text` as typed. */
  | { type: 'addMember'; target: ElementRef; text?: string };

export type EditResult =
  | {
      ok: true;
      /** The whole source, with the change written into it. */
      code: string;
      /** What should be selected afterwards. */
      select: ElementRef[];
      /** Something new whose text the person will want to type next. */
      editText?: ElementRef;
    }
  | { ok: false; reason: string };

export function failed(reason: string): EditResult {
  return { ok: false, reason };
}

/** A diagram's source, read for visual editing. Never changes. */
export interface VisualDocument {
  readonly kind: DiagramKind;
  readonly code: string;
  readonly elements: readonly VisualElement[];
  /** What "Add" adds in this kind of diagram: "node", "participant". */
  readonly addLabel: string;
  /** What a connection is called here: "edge", "message". */
  readonly connectionLabel: string;
  /** Whether elements can be put into groups at all. */
  readonly supportsGroups: boolean;
  /** What `addMember` adds here ("attribute"), if anything. */
  readonly memberLabel?: string;
  /** Carries out an action. The document itself stays as it is. */
  apply(action: VisualAction): EditResult;
}

/**
 * Visual editing for one kind of diagram: reads the source into a document
 * whose parts know where they are written, and writes changes back as small
 * edits to that source.
 */
export interface VisualAdapter {
  readonly kind: DiagramKind;
  /**
   * Reads the source. Null if it is not this kind of diagram, or uses
   * syntax the adapter cannot edit safely. Never throws.
   */
  open(code: string): VisualDocument | null;
}

/** Finds an element of a document by its reference. */
export function elementOf(
  document: VisualDocument,
  ref: ElementRef,
): VisualElement | undefined {
  return document.elements.find((element) => sameRef(element.ref, ref));
}
