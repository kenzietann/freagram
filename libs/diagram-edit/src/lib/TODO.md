# Visual editing: what is left to do

Flowcharts and sequence diagrams can be edited on the canvas. Every other
kind of diagram is edited as code, and the editor says nothing about it
(`VisualState` is `unsupported`).

This file lists what is missing, most useful first, and what each piece
needs. It is kept next to the code so that it changes with it.

## How a kind of diagram gets visual editing

Nothing outside these places has to know that a new kind exists:

1. **`libs/diagram-edit/src/lib/<kind>/parse.ts`** — a reader that keeps the
   position of everything it reads (`Range`s into the source). It must set
   `understood = false` for any line it cannot place: the editor then offers
   nothing rather than risk rewriting something it did not understand.
2. **`…/<kind>/edit.ts`** — one function per change, each returning
   `{ code }` or `{ reason }`. Changes are `TextEdit`s applied with
   `applyEdits`: the smallest edit that does the job, so that formatting and
   comments stay as they were.
3. **`…/<kind>/adapter.ts`** — a `VisualAdapter`: what is in the diagram
   (`VisualElement`: `ref`, `text`, `name`, `source`, `variant`/`variants`,
   `canEditText`, `canConnect`, `canGroup`, `canUngroup`) and
   `apply(action)`.
4. **`registry.ts`** — add the adapter to `ADAPTERS`. `VISUALLY_EDITABLE_KINDS`
   follows from it, and with it the web app's toolbar.
5. **`libs/diagram-render/src/lib/locate.ts`** — a locator: which elements of
   Mermaid's SVG are which `ElementRef` (`shape`, `labels`, `parts`). Thin
   lines listed in `parts` get a wide click area and a highlight by
   themselves.
6. **`backend/renderer/test/visual-edit.e2e-spec.ts`** — fixtures for the
   kind. The suite checks, with the real Mermaid in a real browser, that the
   reader and the locator see the same elements, and that every action on
   every element yields source that Mermaid still draws. _Write these first:_
   they are what tells you how Mermaid really names things in its SVG.
7. **Tests** — `parse.spec.ts` and `edit.spec.ts` next to the code, and a
   flow in `frontend/web-e2e/src/visual-edit.spec.ts`.
8. **Words** — `addLabel` and `connectionLabel` of the document, and the name
   of the variant menu in `visual-toolbar.ts` (`variantText`).

If a kind needs something the model does not have (see below: members of a
class, two ends of a relationship), extend `model.ts` first, in a way the
existing adapters can ignore.

## Diagram types, in the order they should be done

### 1. Class diagrams (`classDiagram`)

- [ ] Reader: `class A`, `class A { … }`, `A : +member()`, generics
      (`List~T~`), annotations (`<<interface>>`), relations with both
      cardinalities and a label (`"1" A --> "*" B : has`), `namespace X { … }`,
      `note for A "…"`, `direction`, `style` / `classDef` / `cssClass`,
      `click` / `link` / `callback`.
- [ ] Elements: class (node), relation (edge), namespace (group), note.
- [ ] Changes: rename a class everywhere it is written; add a class; connect
      two classes; kind of relation as the variant (inheritance `<|--`,
      composition `*--`, aggregation `o--`, association `-->`, dependency
      `..>`, realization `..|>`, plain `--` / `..`); label a relation; delete;
      put classes into a namespace.
- [ ] **Model:** members. Either a `member` element type whose `ref.id` is
      `<class>#<n>`, or (simpler, and enough to start with) the class's text
      edited as several lines: name, then one member per line.
- [ ] Locator: classes are `g.node`s, relations are `path.relation` with ids
      of the form `id_<A>_<B>_<n>`, namespaces are `g.cluster`s — as seen in
      Mermaid 12.4; confirm in the agreement suite before relying on it.

### 2. State diagrams (`stateDiagram-v2`)

- [ ] Reader: `s1 --> s2 : label`, `state "Text" as s1`, `s1 : Text`,
      composite states (`state X { … }`, nested), `[*]`, `<<choice>>` /
      `<<fork>>` / `<<join>>`, notes (one line and block), `--` (concurrency),
      `direction`, `classDef` / `class` / `:::`.
- [ ] Elements: state (node), transition (edge), composite state (group),
      note.
- [ ] Changes: reword a state (its description, not its id); add; connect;
      label a transition; delete; group into a composite state; variant
      state / choice / fork / join.
- [ ] `[*]` is a different node in every scope, and a start or an end
      depending on which side of the arrow it stands: the reader has to name
      them the way Mermaid does (`<scope>_start`, `<scope>_end`).
- [ ] Locator: `g.node` per state, `path.transition` per transition (ids are
      `edge<n>` in order of appearance), `g.cluster` per composite state.

### 3. ER diagrams (`erDiagram`)

- [ ] Reader: `A ||--o{ B : places`, entities with attribute blocks
      (`type name PK,FK "comment"`), aliases (`A["Shown name"]`), `direction`,
      styling.
- [ ] Elements: entity (node), relationship (edge).
- [ ] Changes: rename an entity everywhere; add; connect (a relationship
      needs a label: start with "relates to"); reword; delete.
- [ ] **Model:** a relationship has _two_ things to choose (the cardinality
      at each end) plus identifying / non-identifying. `variant` is one
      choice; this needs `variantGroups: { id, label, options, value }[]` on
      `VisualElement` and a `group` on the `setVariant` action. The toolbar
      then shows one menu per group.
- [ ] **Model:** attributes, as for class members.

### 4. Mindmaps (`mindmap`)

- [ ] A tree written by indentation: the reader has to keep each line's
      indent, and edits have to re-indent whole subtrees.
- [ ] Changes: reword; add a child (`add` with `from`); add a sibling; delete
      a subtree; shape as the variant. There is nothing to connect.
- [ ] Locator: nodes carry no id from the source in the SVG — they have to be
      matched by order.

### Later, or perhaps never on a canvas

- [ ] Timeline, user journey, kanban: lists more than graphs. Reword, add,
      delete, reorder.
- [ ] Gantt, pie, quadrant, XY chart, sankey, radar, treemap, packet: data
      more than drawings — a small table next to the code would serve
      better than clicking on bars.
- [ ] Git graph, requirement, C4, architecture, block: graph-like, but each
      with a grammar of its own. Do them when somebody asks.

## Gaps in what exists

### Flowcharts

- [ ] Move a node into or out of an existing group (today: ungroup, select,
      group again).
- [ ] Give an edge another end, or turn it round (today: delete and connect
      again).
- [ ] Reorder: Mermaid lays out by the order of the source, and there is no
      way to change that order from the canvas.
- [ ] Arrowheads other than the four offered styles (`--o`, `--x`, `<-->`)
      and longer links (`---->`) are kept as they are written, but cannot be
      chosen; choosing a style replaces them.
- [ ] Shapes other than the twelve in the shape menu (the many of the
      `@{ shape: … }` notation, `[\lean left\]`…) are kept as they are
      written and shown as "none of these"; choosing a shape replaces them.
- [ ] Node and edge styles (`style`, `classDef`, `linkStyle`) are kept in step
      with deletions, but cannot be set from the canvas: a colour picker.
- [ ] A new node is written at the end of the source. One added from inside a
      group should be written inside that group.
- [ ] A trailing `%%` comment on a statement is not valid Mermaid in a
      flowchart, and such source is left to the code editor. If Mermaid
      starts accepting it, `flowchart/parse.ts` has to as well.

### Sequence diagrams

- [ ] Notes cannot be added from the canvas (they can be reworded and
      deleted).
- [ ] Blocks (`loop`, `alt` / `else`, `opt`, `par`, `critical`, `break`,
      `rect`, `box`) are understood and kept in step with deletions, but
      cannot be created, reworded or selected.
- [ ] A new message is written at the end. Dropping it between two existing
      messages should put it there; so should dragging a message up or down.
- [ ] Reorder participants (drag a participant sideways).
- [ ] Activations (`+` / `-`, `activate` / `deactivate`) are kept in pairs
      when a message goes, but cannot be added.
- [ ] Half arrowheads (`-|\`, `-//`, `/|-`…) and two-way arrows (`<<->>`) are
      read and kept; the style menu offers the seven common arrows only.
- [ ] Messages to the middle of a lifeline (`A->>()B`) are not read: such a
      diagram is edited as code.
- [ ] Participants with a look set in the code (`@{ "type": "database" }`)
      keep it, and are not offered "Box / Person".

### The canvas

- [ ] Rubber-band selection (drag over empty canvas with a modifier). Today
      Shift+click adds to the selection, and dragging always pans.
- [ ] Copy, cut and paste of what is selected.
- [ ] Touch: handles and text fields work with a finger, but there is no long
      press for "add to the selection".
- [ ] Very large diagrams: every thin line gets a click area. Past a few
      thousand edges this layer should be built for what is in view only.
