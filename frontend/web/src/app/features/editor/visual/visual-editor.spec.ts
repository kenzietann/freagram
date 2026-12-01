import { TestBed } from '@angular/core/testing';
import type { ElementRef as DiagramRef } from '@freagram/diagram-edit';
import type { DiagramDto, UpdateDiagramDto } from '@freagram/shared';
import { DiagramsApi } from '../../../core/api/diagrams.api';
import { MermaidRenderer } from '../../../core/mermaid/mermaid-renderer';
import { ToastService } from '../../../core/ui/toast';
import { EditorStore, RENDER_DEBOUNCE_MS } from '../editor.store';
import { FakeRenderer, aDiagram, aDrawing } from '../testing';
import { PART_ATTRIBUTE, REF_ATTRIBUTE, VisualEditor } from './visual-editor';

const FLOW = [
  'flowchart TD',
  '  A[Start] --> B{Ok?}',
  '  B -->|Yes| C[Done]',
  '',
].join('\n');

const SEQUENCE = [
  'sequenceDiagram',
  '  participant A as Alice',
  '  participant B as Bob',
  '  A->>B: Hello',
  '  Note over A,B: Both',
  '',
].join('\n');

const node = (id: string): DiagramRef => ({ type: 'node', id });
const edge = (id: string): DiagramRef => ({ type: 'edge', id });
const group = (id: string): DiagramRef => ({ type: 'group', id });
const participant = (id: string): DiagramRef => ({ type: 'participant', id });

/** A server that keeps whatever it is sent. */
class FakeApi {
  server: DiagramDto = aDiagram();
  get = vi.fn(async () => ({ ...this.server }));
  update = vi.fn(async (_id: string, body: UpdateDiagramDto) => {
    const { version: _version, ...changes } = body;
    this.server = {
      ...this.server,
      ...changes,
      version: this.server.version + (body.code === undefined ? 0 : 1),
    };
    return { ...this.server };
  });
}

describe('VisualEditor', () => {
  let api: FakeApi;
  let renderer: FakeRenderer;
  let store: EditorStore;
  let visual: VisualEditor;
  let toasts: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    api = new FakeApi();
    renderer = new FakeRenderer();
    // Mermaid, as far as the editor looks at what it draws.
    renderer.outcome = (code) =>
      code.includes('oops')
        ? {
            ok: false,
            error: {
              message: 'Parse error',
              detail: 'Bad line',
              line: 4,
              column: 3,
            },
          }
        : aDrawing(code);
    TestBed.configureTestingModule({
      providers: [
        EditorStore,
        VisualEditor,
        { provide: DiagramsApi, useValue: api },
        { provide: MermaidRenderer, useValue: renderer },
      ],
    });
    store = TestBed.inject(EditorStore);
    visual = TestBed.inject(VisualEditor);
    toasts = TestBed.inject(ToastService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, 'elementsFromPoint');
  });

  /** Lets what is under way finish: a render, and what follows from it. */
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
  };

  async function opened(code = FLOW, overrides: Partial<DiagramDto> = {}) {
    api.server = aDiagram({ code, ...overrides });
    await store.load('d1');
    await settle();
  }

  /** What Mermaid drew for a part of the diagram. */
  function drawn(ref: DiagramRef): Element {
    const located = visual.index()?.find(ref);
    if (!located) throw new Error(`not drawn: ${ref.type} ${ref.id}`);
    return located.shape;
  }
  const click = (ref: DiagramRef, additive = false) =>
    visual.pick({ target: drawn(ref), x: 0, y: 0, additive });
  const selection = () =>
    visual
      .selection()
      .map((element) => `${element.ref.type}:${element.ref.id}`);
  const lines = () => store.code().split('\n');

  describe('when it can be used', () => {
    it('offers a flowchart that is drawn as it is written', async () => {
      await opened();
      expect(visual.state()).toBe('ready');
      expect(visual.ready()).toBe(true);
      expect(
        visual.document()?.elements.map((element) => element.name),
      ).toEqual([
        'Node “Start”',
        'Node “Ok?”',
        'Node “Done”',
        'Edge from “Start” to “Ok?”',
        'Edge “Yes” from “Ok?” to “Done”',
      ]);
    });

    it('offers a sequence diagram too', async () => {
      await opened(SEQUENCE);
      expect(visual.state()).toBe('ready');
      expect(visual.document()?.kind).toBe('sequence');
    });

    it('has nothing to offer for a kind of diagram it does not know', async () => {
      await opened('classDiagram\n  class Animal\n');
      expect(visual.state()).toBe('unsupported');
      expect(visual.document()).toBeNull();
    });

    it('can still be used while the drawing is a moment behind the source', async () => {
      await opened();
      store.edit(FLOW.replace('Start', 'Begin'));
      expect(visual.state()).toBe('busy');
      expect(visual.catchingUp()).toBe(true);
      expect(visual.usable()).toBe(true);
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
      TestBed.tick();
      expect(visual.state()).toBe('ready');
      expect(visual.catchingUp()).toBe(false);
    });

    it('makes a change to the code as it is by then, not as it was drawn', async () => {
      await opened();
      click(node('A'));
      // Typed a moment ago; the canvas still shows "Start".
      store.edit(FLOW.replace('Start', 'Begin'));
      visual.connect(node('A'), node('C'));
      expect(lines()[1]).toBe('  A[Begin] --> B{Ok?}');
      expect(lines()).toContain('  A --> C');
      await settle();
      expect(visual.state()).toBe('ready');
      expect(selection()).toEqual(['edge:L_A_C_0']);
    });

    it('asks for a moment when the code cannot be read just then', async () => {
      const error = vi.spyOn(toasts, 'error');
      await opened(SEQUENCE);
      // Somebody is halfway through typing an arrow.
      store.edit(`${SEQUENCE}  A=>>B: on its way\n`);
      expect(visual.usable()).toBe(true);
      expect(visual.run({ type: 'add' })).toBe(false);
      expect(error).toHaveBeenCalledWith(
        'The code is being changed right now. Try again in a moment.',
      );
      expect(store.code()).toContain('A=>>B');
    });

    it('waits while the source has an error', async () => {
      await opened();
      store.edit(`${FLOW}  oops\n`);
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
      expect(store.renderError()).not.toBeNull();
      expect(visual.state()).toBe('busy');
      // Nothing can be changed from the canvas until it is fixed.
      expect(visual.catchingUp()).toBe(false);
      expect(visual.usable()).toBe(false);
      expect(visual.run({ type: 'add' })).toBe(false);
      click(node('A'));
      expect(
        visual.onKey(new KeyboardEvent('keydown', { key: 'Delete' })),
      ).toBe(false);
      visual.editText(node('A'));
      expect(visual.editing()).toBeNull();
    });

    it('leaves source it does not fully understand to the code editor', async () => {
      await opened('sequenceDiagram\n  A=>>B: no such arrow\n');
      expect(visual.state()).toBe('unreadable');
      expect(visual.run({ type: 'add' })).toBe(false);
    });

    it('does not trust a drawing that shows something else than the source says', async () => {
      // Mermaid read it differently: a node the editor knows nothing of.
      renderer.outcome = (code) => aDrawing(`${code}  X --> Y\n`);
      await opened();
      expect(visual.document()).not.toBeNull();
      expect(visual.index()).toBeNull();
      expect(visual.state()).toBe('unreadable');
    });

    it('lets a viewer look, and select nothing', async () => {
      await opened(FLOW, { role: 'viewer' });
      expect(visual.state()).toBe('readonly');
      click(node('A'));
      expect(visual.selection()).toEqual([]);
      expect(visual.selectedSource()).toBeNull();
      expect(visual.run({ type: 'add' })).toBe(false);
    });
  });

  describe('selecting', () => {
    it('selects what is clicked, and nothing on a click beside it', async () => {
      await opened();
      click(node('B'));
      expect(selection()).toEqual(['node:B']);
      expect(visual.selected()?.name).toBe('Node “Ok?”');
      expect(visual.isSelected(node('B'))).toBe(true);

      visual.pick({ target: document.body, x: 0, y: 0, additive: false });
      expect(selection()).toEqual([]);
      expect(visual.selected()).toBeNull();
    });

    it('selects an edge by its line or its label', async () => {
      await opened();
      click(edge('L_B_C_0'));
      expect(selection()).toEqual(['edge:L_B_C_0']);
      const label = visual.index()?.find(edge('L_A_B_0'))?.labels[0];
      visual.pick({ target: label as Element, x: 0, y: 0, additive: false });
      expect(selection()).toEqual(['edge:L_A_B_0']);
    });

    it('adds to the selection, and takes away from it, with Shift', async () => {
      await opened();
      click(node('A'));
      click(node('C'), true);
      expect(selection()).toEqual(['node:A', 'node:C']);
      // More than one: there is no "the selected element".
      expect(visual.selected()).toBeNull();
      click(node('A'), true);
      expect(selection()).toEqual(['node:C']);
    });

    it('knows where the selected element is written', async () => {
      await opened();
      const at = () => {
        const source = visual.selectedSource();
        return source && store.code().slice(source.from, source.to);
      };
      expect(at()).toBeNull();
      click(node('B'));
      expect(at()).toBe('B{Ok?}');
      click(edge('L_B_C_0'));
      expect(at()).toBe('-->|Yes|');
      click(node('A'), true);
      expect(at()).toBeNull();
    });

    it('takes a wide copy of a thin line for the line itself', async () => {
      await opened();
      // What the layer draws over an edge so that it can be clicked.
      const copy = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path',
      );
      copy.setAttribute(REF_ATTRIBUTE, 'edge:L_A_B_0');
      expect(visual.refAt(copy)).toEqual(edge('L_A_B_0'));
      copy.setAttribute(REF_ATTRIBUTE, 'edge:L_gone_0');
      expect(visual.refAt(copy)).toBeNull();
      expect(visual.refAt(null)).toBeNull();
    });

    it('forgets a selection that is no longer in the diagram', async () => {
      await opened();
      click(node('C'));
      store.edit('flowchart TD\n  A[Start] --> B{Ok?}\n');
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
      TestBed.tick();
      expect(visual.state()).toBe('ready');
      expect(selection()).toEqual([]);
    });
  });

  describe('what lies at a point', () => {
    const copyOf = (ref: DiagramRef, part: number) => {
      const copy = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path',
      );
      copy.setAttribute(REF_ATTRIBUTE, `${ref.type}:${ref.id}`);
      copy.setAttribute(PART_ATTRIBUTE, String(part));
      return copy;
    };
    const under = (...elements: Element[]) => {
      Object.defineProperty(document, 'elementsFromPoint', {
        configurable: true,
        value: () => elements,
      });
    };

    it('is nothing where the page cannot say', async () => {
      await opened();
      expect(visual.refsAt(10, 10)).toEqual([]);
    });

    it('prefers what is drawn over a thin line to the wide copy of that line', async () => {
      await opened(SEQUENCE);
      const note = drawn({ type: 'note', id: '0' });
      // The copy of Alice's lifeline lies over everything; the note is
      // drawn over the lifeline itself.
      under(copyOf(participant('A'), 1), note);
      expect(visual.refsAt(10, 10)).toEqual([
        { type: 'note', id: '0' },
        participant('A'),
      ]);
      visual.pick({ target: note, x: 10, y: 10, additive: false });
      expect(selection()).toEqual(['note:0']);
    });

    it('prefers the wide copy of a line to what the line is drawn over', async () => {
      await opened('flowchart TD\n  subgraph box [Box]\n    A --> B\n  end\n');
      const frame = drawn(group('box'));
      under(copyOf(edge('L_A_B_0'), 0), frame);
      expect(visual.refsAt(10, 10)).toEqual([edge('L_A_B_0'), group('box')]);
    });

    it('names each part once, the one on top first', async () => {
      await opened(SEQUENCE);
      const box = drawn(participant('B'));
      const message = drawn({ type: 'message', id: '0' });
      under(
        copyOf({ type: 'message', id: '0' }, 0),
        copyOf(participant('B'), 1),
        message,
        box,
        document.body,
      );
      expect(visual.refsAt(10, 10)).toEqual([
        { type: 'message', id: '0' },
        participant('B'),
      ]);
    });
  });

  describe('changing the diagram', () => {
    it('writes a new text into the code and draws it at once', async () => {
      await opened();
      visual.open({ target: drawn(node('A')), x: 0, y: 0, additive: false });
      expect(visual.editing()).toEqual(node('A'));
      expect(selection()).toEqual(['node:A']);

      const rendersBefore = renderer.calls.length;
      visual.finishText('Begin here');
      expect(visual.editing()).toBeNull();
      expect(lines()[1]).toBe('  A[Begin here] --> B{Ok?}');
      // (Not after the pause that typing gets.)
      expect(renderer.calls.length).toBe(rendersBefore + 1);
      await settle();
      expect(visual.state()).toBe('ready');
      expect(visual.selected()?.text).toBe('Begin here');
      expect(visual.announcement()).toBe('Text changed');
    });

    it('leaves the code alone when the text is as it was, or typing was given up', async () => {
      await opened();
      visual.editText(node('A'));
      visual.finishText('  Start ');
      expect(store.code()).toBe(FLOW);

      visual.editText(node('A'));
      visual.finishText(null);
      expect(visual.editing()).toBeNull();
      expect(store.code()).toBe(FLOW);
      expect(store.saveState()).toBe('saved');
    });

    it('changes the shape of a node and the style of an edge', async () => {
      await opened();
      click(node('A'));
      visual.setVariant('stadium');
      expect(lines()[1]).toBe('  A([Start]) --> B{Ok?}');
      expect(visual.announcement()).toBe('Changed to Pill');
      await settle();

      click(edge('L_A_B_0'));
      visual.setVariant('dotted');
      expect(lines()[1]).toBe('  A([Start]) -.-> B{Ok?}');
    });

    it('adds a node and asks for its name once it is drawn', async () => {
      await opened();
      visual.add();
      expect(lines()).toContain('  D[New node]');
      expect(visual.announcement()).toBe('Added a node');
      // Not yet: there is nothing on the canvas to type over.
      expect(visual.editing()).toBeNull();
      await settle();
      expect(selection()).toEqual(['node:D']);
      expect(visual.editing()).toEqual(node('D'));
    });

    it('adds a node connected from the selected one', async () => {
      await opened();
      click(node('C'));
      visual.add(true);
      expect(lines()).toContain('  C --> D[New node]');
      await settle();
      expect(visual.editing()).toEqual(node('D'));
    });

    it('connects two parts of the diagram', async () => {
      await opened();
      visual.connect(node('A'), node('C'));
      expect(lines()).toContain('  A --> C');
      expect(visual.announcement()).toBe('Added an edge');
      await settle();
      expect(selection()).toEqual(['edge:L_A_C_0']);
    });

    it('sends a message between two participants', async () => {
      await opened(SEQUENCE);
      visual.connect(participant('B'), participant('A'));
      expect(lines()).toContain('  B->>A: Message');
      expect(visual.announcement()).toBe('Added a message');
      await settle();
      expect(visual.editing()).toEqual({ type: 'message', id: '1' });
    });

    it('deletes what is selected, with everything that hangs on it', async () => {
      await opened();
      click(node('B'));
      visual.delete();
      expect(lines()).toEqual(['flowchart TD', '  A[Start]', '  C[Done]', '']);
      expect(visual.announcement()).toBe('Deleted');
      await settle();
      expect(selection()).toEqual([]);

      click(node('A'));
      click(node('C'), true);
      visual.delete();
      expect(visual.announcement()).toBe('Deleted 2 things');
    });

    it('says the same thing twice so that it is heard twice', async () => {
      await opened();
      click(edge('L_A_B_0'));
      visual.delete();
      const first = visual.announcement();
      await settle();
      click(edge('L_B_C_0'));
      visual.delete();
      expect(visual.announcement().trim()).toBe(first);
      expect(visual.announcement()).not.toBe(first);
    });

    it('puts nodes into a group, names it, and takes it apart again', async () => {
      await opened();
      click(node('B'));
      click(node('C'), true);
      visual.group();
      expect(visual.announcement()).toBe('Grouped');
      expect(lines()).toContain('  subgraph group1 [Group]');
      await settle();
      expect(selection()).toEqual(['group:group1']);
      expect(visual.editing()).toEqual(group('group1'));

      visual.finishText('Checks');
      expect(lines()).toContain('  subgraph group1 [Checks]');
      await settle();

      visual.ungroup();
      expect(store.code()).not.toContain('subgraph');
      await settle();
      // What was inside stays selected.
      expect(selection()).toEqual(['node:B', 'node:C']);
    });

    it('offers groups for what can be grouped only', async () => {
      await opened();
      click(edge('L_A_B_0'));
      visual.group();
      visual.ungroup();
      expect(store.code()).toBe(FLOW);
    });

    it('says why when something cannot be done', async () => {
      const error = vi.spyOn(toasts, 'error');
      await opened();
      expect(visual.run({ type: 'ungroup', target: node('A') })).toBe(false);
      expect(error).toHaveBeenCalledWith(
        'That cannot be done to this part of a flowchart.',
      );
      expect(store.code()).toBe(FLOW);
    });

    it('stops asking for the text of something that is gone', async () => {
      await opened();
      visual.editText(node('C'));
      store.edit('flowchart TD\n  A[Start] --> B{Ok?}\n');
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
      TestBed.tick();
      expect(visual.editing()).toBeNull();
    });
  });

  describe('keys on the canvas', () => {
    const press = (key: string, init: KeyboardEventInit = {}) =>
      visual.onKey(new KeyboardEvent('keydown', { key, ...init }));

    it('deletes with Delete and Backspace', async () => {
      await opened();
      expect(press('Delete')).toBe(false);
      click(edge('L_B_C_0'));
      expect(press('Delete')).toBe(true);
      expect(lines()[2]).toBe('  C[Done]');
      await settle();
      click(node('C'));
      expect(press('Backspace')).toBe(true);
      expect(store.code()).not.toContain('Done');
    });

    it('starts typing with Enter or F2, and lets go with Escape', async () => {
      await opened();
      expect(press('Enter')).toBe(false);
      click(node('A'));
      expect(press('Enter')).toBe(true);
      expect(visual.editing()).toEqual(node('A'));
      visual.finishText(null);
      expect(press('F2')).toBe(true);
      expect(visual.editing()).toEqual(node('A'));

      expect(press('Escape')).toBe(true);
      expect(visual.editing()).toBeNull();
      expect(selection()).toEqual([]);
      expect(press('Escape')).toBe(false);
    });

    it('leaves shortcuts and other keys to whoever wants them', async () => {
      await opened();
      click(node('A'));
      expect(press('Delete', { ctrlKey: true })).toBe(false);
      expect(press('Backspace', { metaKey: true })).toBe(false);
      expect(press('a')).toBe(false);
      expect(store.code()).toBe(FLOW);
    });
  });

  describe('the caret in the code', () => {
    it('points out the element it is on: the one written most narrowly around it', async () => {
      await opened();
      visual.hintAt(FLOW.indexOf('Ok?'));
      expect(visual.hinted()).toEqual(node('B'));
      visual.hintAt(FLOW.indexOf('-->|Yes|') + 2);
      expect(visual.hinted()).toEqual(edge('L_B_C_0'));
      // On the first line there is nothing of the diagram.
      visual.hintAt(3);
      expect(visual.hinted()).toBeNull();
      visual.hintAt(FLOW.indexOf('Done'));
      visual.hintAt(null);
      expect(visual.hinted()).toBeNull();
    });

    it('points at nothing while the canvas cannot be edited', async () => {
      await opened(FLOW, { role: 'viewer' });
      visual.hintAt(FLOW.indexOf('Ok?'));
      expect(visual.hinted()).toBeNull();
    });
  });
});
