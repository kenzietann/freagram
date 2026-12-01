# @freagram/diagram-edit

Editing diagrams as diagrams: the code behind the visual editor.

Mermaid lays diagrams out by itself, so "visual editing" means changing the
graph — renaming a node, connecting two nodes, deleting an edge — and writing
that change back into the Mermaid source as a small, clean edit that leaves
the rest of the source (formatting, comments) exactly as it was.

Each kind of diagram has an **adapter** (`VisualAdapter`):

```
source ──open()──▶ VisualDocument ──apply(action)──▶ new source
                      │
                      └─ elements: what is in the diagram, and where each
                         thing is written in the source
```

Nothing in here depends on the DOM, Angular or NestJS: the web app pairs each
adapter with a "locator" (`libs/diagram-render/src/lib/locate.ts`) that finds
the elements in the drawn SVG.

Two rules hold for every adapter:

- **Nothing is guessed.** A source the reader does not understand completely
  is not opened at all (`open()` returns `null`), and the editor leaves it to
  the code editor.
- **Mermaid has the last word.** The reader is a reader of its own, so it is
  checked against the real Mermaid: `backend/renderer/test/visual-edit.e2e-spec.ts`
  draws a range of sources in a real browser and verifies that the adapter
  sees the elements Mermaid draws, and that every change it can make yields
  source Mermaid still draws.

| Diagram            | Adapter                |
| ------------------ | ---------------------- |
| Flowchart          | `flowchartAdapter`     |
| Sequence diagram   | `sequenceAdapter`      |
| Class, state, ER…  | see `src/lib/TODO.md`  |
