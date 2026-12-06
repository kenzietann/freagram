import {
  type ElementRef,
  type VisualAction,
  type VisualDocument,
  openVisualDocument,
  refKey,
} from '@freagram/diagram-edit';
import {
  type DiagramIndex,
  type LocatedElement,
  indexDiagram,
  matchesSource,
} from '@freagram/diagram-render';
import { JSDOM } from 'jsdom';
import { type TestRenderer, startRenderer } from './support';

/**
 * The visual editor reads Mermaid source with a reader of its own and finds
 * things in Mermaid's SVG by the ids Mermaid gives them. Both are only
 * right as long as they agree with Mermaid itself — which is what this
 * suite checks, with the real Mermaid, in a real browser:
 *
 *  1. For a range of sources, the editor finds exactly the nodes, edges,
 *     groups, participants and messages that Mermaid draws, under the same
 *     ids, saying the same things.
 *  2. Every kind of edit, applied to each of them, yields source that
 *     Mermaid still draws — and that the editor still reads the same way.
 */

const FLOWCHARTS: Record<string, string> = {
  plain: `flowchart TD
    A[Start] --> B{Is it ok?}
    B -->|Yes| C([Done])
    B -- No --> D[(Store it)]
    D --> A
`,
  shapes: `graph LR
    a[Rect] --> b(Rounded) --> c([Stadium]) --> d[[Subroutine]]
    d --> e[(Cylinder)] --> f((Circle)) --> g(((Double))) --> h{Diamond}
    h --> i{{Hexagon}} --> j[/Lean right/] --> k[\\Lean left\\]
    k --> l[/Trapezoid\\] --> m[\\Trapezoid alt/] --> n>Odd]
`,
  arrows: `flowchart LR
    A --> B --- C -.-> D ==> E --o F --x G <--> H
    A -- one --> C
    A -. two .-> D
    A == three ==> E
    A ---->|four| F
    B ~~~ G
    G -->|"five (5)"| H
`,
  bundles: `flowchart TD
    A[One] & B --> C & D[Four]
    C --> E
    A --> C
    A --> C
    B -->|again| C
`,
  groups: `flowchart TD
    start --> check
    subgraph review [Review steps]
        direction LR
        check{Check} --> fix[Fix it]
        subgraph Deep group
            fix --> verify
        end
    end
    subgraph publishing
        verify --> publish
    end
    subgraph "Quoted title"
        archive
    end
    publish --> archive
    start --> review
`,
  ids: `flowchart TD
    my-node --> node_2 --> 3rd.one
    3rd.one --> Größe[Größe: 5 m]
    Größe --> a&b
    v1.0/final --> my-node
`,
  texts: `flowchart TD
    A["Say #quot;hi#quot; (twice)"] --> B["two<br/>lines"]
    B --> C["50% & more; #35;1"]
    C -->|"if x > 5"| D[plain text, with: punctuation!]
`,
  styled: `---
title: Styled
---
%%{init: {"flowchart": {"curve": "basis"}}}%%
%% A comment before the header
flowchart TD
    %% and one after it
    A[One]:::wide --> B --> C
    B --> D; D --> A;
    classDef wide stroke-width:4px
    class B,C wide
    style D fill:#f96,stroke:#333
    click A href "https://example.com" "Open"
    linkStyle 0,2 stroke:#f00
    linkStyle default stroke-width:2px
`,
  newer: `flowchart TD
    A@{ shape: diam, label: "Decide" } --> B@{ shape: cyl }
    B --> C@{ shape: doc, label: "A document" }
    A e1@--> C
`,
};

const SEQUENCES: Record<string, string> = {
  implicit: `sequenceDiagram
    Alice->>Bob: Hello Bob
    Bob-->>Alice: Hi Alice
    Alice-)Carol: See you
`,
  declared: `sequenceDiagram
    autonumber
    participant W as Web app
    actor U as User
    participant Payment service
    U->>W: Click "Pay"
    W->>+Payment service: Charge
    Payment service-->>-W: Done
    Note right of W: Thinking<br/>hard
    Note over U,W: Both wait
    W--xU: Receipt lost
`,
  blocks: `sequenceDiagram
    participant A
    participant B
    loop Every minute
        A->>B: ping
        alt up
            B-->>A: pong
        else down
            B--)A: nothing
        end
    end
    opt Maybe
        A->B: line
    end
    activate A
    A->>A: think  # a comment
    deactivate A
`,
  arrows: `sequenceDiagram
    participant A
    participant B
    A<<->>B: both ways
    A<<-->>B: both ways, dotted
    A-|\\B: top half
    A-|/B: bottom half
    A-\\\\B: top stroke
    A-//B: bottom stroke
    A/|-B: top half, back
    A\\|-B: bottom half, back
    A//-B: top stroke, back
    A\\\\-B: bottom stroke, back
    A--|\\B: dotted top half
    A--|/B: dotted bottom half
    A--\\\\B: dotted top stroke
    A--//B: dotted bottom stroke
    A/|--B: dotted top half, back
    A\\|--B: dotted bottom half, back
    A//--B: dotted top stroke, back
    A\\\\--B: dotted bottom stroke, back
`,
};

const ERS: Record<string, string> = {
  shop: `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ LINE-ITEM : contains
    CUSTOMER }|..|| "Delivery address" : "uses for shipping"
    CUSTOMER {
        string name
        string email PK "their login"
    }
    ORDER {
        int id PK
        date placed
    }
`,
  aliases: `---
title: People
---
erDiagram
    %% who owns what
    direction LR
    p[Person] {
        string name
    }
    c["Café table"]
    p |o--o| c : sits
    p }o..o{ Thing : owns
    c ||--|{ Thing : holds
    style p fill:#fde
    classDef big font-size:20px
    class Thing,c big
`,
  attributes: `erDiagram
    ITEM { string sku PK int count }
    ITEM {
        varchar(10,2) price UK "with tax"
        %% kept
        string[] tags
    }
    ITEM ||--o{ TAG : has
    TAG {
    }
`,
  lonely: `erDiagram
    X {
        string a
    }
    A ||--o{ B : r
    B ||--o{ X : s
    Solo
`,
};

/** Text with everything in it that means something to Mermaid. */
const TRICKY = 'Say "hi" (twice), 50% [of] it; #1 & end';

describe('Visual editing against real Mermaid (e2e)', () => {
  let renderer: TestRenderer;

  beforeAll(async () => {
    renderer = await startRenderer({
      RENDERER_POOL_SIZE: '4',
      RENDERER_QUEUE_LIMIT: '200',
    });
  });
  afterAll(() => renderer.close());

  /** Draws the source with the real Mermaid; fails if Mermaid refuses it. */
  async function draw(code: string): Promise<SVGSVGElement> {
    const response = await renderer.render({ code, layout: 'dagre' });
    if (response.status !== 200 || !response.body.ok) {
      throw new Error(
        `Mermaid does not draw this:\n${code}\n→ ${JSON.stringify(response.body).slice(0, 300)}`,
      );
    }
    // (Without the inline styles, which nothing here looks at and jsdom
    // takes a long time to make sense of.)
    const svg = (response.body.data as string).replace(/\sstyle="[^"]*"/g, '');
    const dom = new JSDOM(svg, { contentType: 'image/svg+xml' });
    return dom.window.document.documentElement as unknown as SVGSVGElement;
  }

  // (Without quotes: an attribute's comment is written in them, and drawn
  // without.)
  const said = (text: string | null | undefined) =>
    (text ?? '').replace(/[\s"]+/g, '');
  /** What a part of the drawing says, all its lines together. */
  const shown = (located: LocatedElement | null) =>
    said(located?.labels.map((label) => label.textContent).join(''));

  /** The drawing shows what the editor read — the same things, saying the same. */
  async function expectAgreement(
    document: VisualDocument,
  ): Promise<DiagramIndex> {
    const index = indexDiagram(document.kind, await draw(document.code));
    if (!index) throw new Error(`No locator for ${document.kind}`);
    const drawn = index.elements.map((element) => refKey(element.ref)).sort();
    const read = document.elements.map((element) => refKey(element.ref)).sort();
    expect({ code: document.code, ids: drawn }).toEqual({
      code: document.code,
      ids: read,
    });
    expect(
      matchesSource(
        index,
        document.elements.map((element) => element.ref),
      ),
    ).toBe(true);
    for (const element of document.elements) {
      const located = index.find(element.ref);
      // A group Mermaid drew a title for; an edge with a label; every node.
      if (
        !located?.labels.length ||
        (element.ref.type === 'edge' && !element.text)
      ) {
        continue;
      }
      expect({ of: refKey(element.ref), says: shown(located) }).toEqual({
        of: refKey(element.ref),
        says: said(element.text),
      });
    }
    return index;
  }

  function open(code: string): VisualDocument {
    const document = openVisualDocument(code);
    if (!document) throw new Error(`The editor does not read this:\n${code}`);
    return document;
  }

  /** Every kind of edit there is to make to this document. */
  function actionsFor(document: VisualDocument): VisualAction[] {
    const actions: VisualAction[] = [{ type: 'add' }];
    const connectable = document.elements.filter(
      (element) => element.canConnect,
    );
    const groupable = document.elements.filter((element) => element.canGroup);
    for (const element of document.elements) {
      const target = element.ref;
      if (element.canEditText) {
        actions.push({ type: 'setText', target, text: TRICKY });
        actions.push({ type: 'setText', target, text: 'Two\nlines' });
        actions.push({ type: 'setText', target, text: 'Plain words' });
      }
      for (const variant of element.variants) {
        actions.push({ type: 'setVariant', target, variant: variant.id });
      }
      for (const group of element.variantGroups ?? []) {
        for (const option of group.options) {
          if (option.id === group.value) continue;
          actions.push({
            type: 'setVariant',
            target,
            group: group.id,
            variant: option.id,
          });
        }
      }
      if (element.canConnect) actions.push({ type: 'add', from: target });
      if (element.canAddMember) actions.push({ type: 'addMember', target });
      if (element.canUngroup) actions.push({ type: 'ungroup', target });
      actions.push({ type: 'delete', targets: [target] });
    }
    for (const from of connectable.slice(0, 4)) {
      for (const to of connectable.slice(0, 4)) {
        actions.push({ type: 'connect', from: from.ref, to: to.ref });
      }
    }
    if (groupable.length > 0) {
      actions.push({ type: 'group', targets: [groupable[0].ref] });
      actions.push({
        type: 'group',
        targets: groupable.slice(0, 3).map((element) => element.ref),
      });
      actions.push({
        type: 'delete',
        targets: groupable.slice(0, 2).map((element) => element.ref),
      });
    }
    return actions;
  }

  /** Refusals that are answers, not failures. */
  const REFUSALS = [
    /different groups/,
    /characters a participant's name cannot have/,
    /has a look set in the code/,
    /cannot be done to this part/,
    /no groups to edit/,
    /Write an attribute as a type and a name/,
  ];

  const describeAction = (action: VisualAction) => JSON.stringify(action);

  async function expectEveryEditToWork(code: string): Promise<number> {
    const document = open(code);
    const actions = actionsFor(document);
    let made = 0;
    // A few at a time: each is a page in the browser.
    for (let start = 0; start < actions.length; start += 4) {
      await Promise.all(
        actions.slice(start, start + 4).map(async (action) => {
          const result = document.apply(action);
          if (!result.ok) {
            if (REFUSALS.some((refusal) => refusal.test(result.reason))) return;
            throw new Error(
              `${describeAction(action)} was refused: ${result.reason}\n${code}`,
            );
          }
          made++;
          let next: VisualDocument;
          try {
            next = open(result.code);
            const index = await expectAgreement(next);
            for (const ref of result.select) {
              expect(index.find(ref)).not.toBeNull();
            }
            if (action.type === 'setText') {
              // What was typed is what the diagram now says.
              expect(shown(index.find(result.select[0] as ElementRef))).toBe(
                said(action.text),
              );
            }
          } catch (error) {
            throw new Error(
              `After ${describeAction(action)}:\n${result.code}\n${
                error instanceof Error ? error.message : String(error)
              }`,
              { cause: error },
            );
          }
        }),
      );
    }
    return made;
  }

  describe('flowcharts', () => {
    it.each(Object.keys(FLOWCHARTS))(
      'reads "%s" as Mermaid draws it',
      async (name) => {
        await expectAgreement(open(FLOWCHARTS[name]));
      },
    );

    it.each(Object.keys(FLOWCHARTS))(
      'makes every edit to "%s" in a way Mermaid accepts',
      async (name) => {
        expect(await expectEveryEditToWork(FLOWCHARTS[name])).toBeGreaterThan(
          5,
        );
      },
      240_000,
    );
  });

  describe('sequence diagrams', () => {
    it.each(Object.keys(SEQUENCES))(
      'reads "%s" as Mermaid draws it',
      async (name) => {
        await expectAgreement(open(SEQUENCES[name]));
      },
    );

    it.each(Object.keys(SEQUENCES))(
      'makes every edit to "%s" in a way Mermaid accepts',
      async (name) => {
        expect(await expectEveryEditToWork(SEQUENCES[name])).toBeGreaterThan(5);
      },
      240_000,
    );
  });

  describe('ER diagrams', () => {
    it.each(Object.keys(ERS))(
      'reads "%s" as Mermaid draws it',
      async (name) => {
        await expectAgreement(open(ERS[name]));
      },
    );

    it.each(Object.keys(ERS))(
      'makes every edit to "%s" in a way Mermaid accepts',
      async (name) => {
        expect(await expectEveryEditToWork(ERS[name])).toBeGreaterThan(5);
      },
      240_000,
    );
  });

  it('keeps participants in their order when one is declared', async () => {
    const document = open(SEQUENCES['implicit']);
    const order = async (code: string) => {
      const svg = await draw(code);
      return [...svg.querySelectorAll('[data-et="participant"]')]
        .map((box) => ({
          id: box.getAttribute('data-id'),
          x: Number(
            box.querySelector('rect, line')?.getAttribute('x') ??
              box.querySelector('line')?.getAttribute('x1') ??
              0,
          ),
        }))
        .sort((a, b) => a.x - b.x)
        .map((box) => box.id);
    };
    expect(await order(document.code)).toEqual(['Alice', 'Bob', 'Carol']);

    const result = document.apply({
      type: 'setVariant',
      target: { type: 'participant', id: 'Bob' },
      variant: 'actor',
    });
    if (!result.ok) throw new Error(result.reason);
    expect(await order(result.code)).toEqual(['Alice', 'Bob', 'Carol']);
  });
});
