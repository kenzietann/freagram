import { Component, inject } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { ElementRef as DiagramRef } from '@freagram/diagram-edit';
import type { DiagramDto, UpdateDiagramDto } from '@freagram/shared';
import { DiagramsApi } from '../../../core/api/diagrams.api';
import { MermaidRenderer } from '../../../core/mermaid/mermaid-renderer';
import { DiagramCanvas } from '../diagram-canvas';
import { EditorStore } from '../editor.store';
import { FakeRenderer, aDiagram, aDrawing } from '../testing';
import { VisualEditor } from './visual-editor';
import { VisualLayer } from './visual-layer';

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
  '',
].join('\n');

const node = (id: string): DiagramRef => ({ type: 'node', id });
const edge = (id: string): DiagramRef => ({ type: 'edge', id });

/** The layer where it lives: over the diagram, inside the canvas. */
@Component({
  imports: [DiagramCanvas, VisualLayer],
  template: `
    <fg-diagram-canvas
      [diagram]="store.rendered()"
      (picked)="visual.pick($event)"
      (opened)="visual.open($event)"
    >
      <fg-visual-layer canvasOverlay />
    </fg-diagram-canvas>
  `,
})
class Host {
  protected readonly store = inject(EditorStore);
  protected readonly visual = inject(VisualEditor);
}

const rect = (left: number, top: number, width: number, height: number) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  }) as DOMRect;

/** A matrix that changes nothing: all the layer needs to copy a line. */
const IDENTITY = {
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: 0,
  f: 0,
  inverse: () => IDENTITY,
  multiply: () => IDENTITY,
};

describe('VisualLayer', () => {
  let fixture: ComponentFixture<Host>;
  let element: HTMLElement;
  let store: EditorStore;
  let visual: VisualEditor;
  let server: DiagramDto;
  /** Where things are on the screen (jsdom lays nothing out). */
  let boxes: Map<Element, DOMRect>;

  const settle = async () => {
    for (let round = 0; round < 4; round++) {
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
    }
    fixture.detectChanges();
  };

  async function opened(code = FLOW, overrides: Partial<DiagramDto> = {}) {
    server = aDiagram({ code, ...overrides });
    await store.load('d1');
    await settle();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    boxes = new Map();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly callback: ResizeObserverCallback) {}
        observe(): void {
          this.callback(
            [
              { contentRect: { width: 1000, height: 600 } },
            ] as ResizeObserverEntry[],
            this as unknown as ResizeObserver,
          );
        }
        unobserve(): void {
          /* no layout in jsdom */
        }
        disconnect(): void {
          /* no layout in jsdom */
        }
      },
    );
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        return boxes.get(this) ?? rect(0, 0, 0, 0);
      },
    );
    // Neither pointer capture nor SVG matrices exist in jsdom.
    HTMLElement.prototype.setPointerCapture ??= () => undefined;
    HTMLElement.prototype.releasePointerCapture ??= () => undefined;
    HTMLElement.prototype.hasPointerCapture ??= () => false;
    Object.defineProperty(SVGElement.prototype, 'getScreenCTM', {
      configurable: true,
      value: () => IDENTITY,
    });
    Object.defineProperty(MouseEvent.prototype, 'pointerId', {
      value: 1,
      configurable: true,
    });

    const renderer = new FakeRenderer();
    renderer.outcome = (code) => aDrawing(code);
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        EditorStore,
        VisualEditor,
        {
          provide: DiagramsApi,
          useValue: {
            get: async () => ({ ...server }),
            update: async (_id: string, body: UpdateDiagramDto) => ({
              ...server,
              ...body,
            }),
          },
        },
        { provide: MermaidRenderer, useValue: renderer },
      ],
    });
    store = TestBed.inject(EditorStore);
    visual = TestBed.inject(VisualEditor);
    fixture = TestBed.createComponent(Host);
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(SVGElement.prototype, 'getScreenCTM');
    Reflect.deleteProperty(document, 'elementsFromPoint');
  });

  const layer = () => element.querySelector('fg-visual-layer') as HTMLElement;
  const all = (selector: string) => [
    ...layer().querySelectorAll<HTMLElement>(selector),
  ];
  const field = () => layer().querySelector<HTMLTextAreaElement>('.field');
  const viewport = () => element.querySelector('.viewport') as HTMLElement;
  /** What Mermaid drew for a part of the diagram. */
  const drawn = (ref: DiagramRef): Element => {
    const located = visual.index()?.find(ref);
    if (!located) throw new Error(`not drawn: ${ref.type} ${ref.id}`);
    return located.shape;
  };
  const select = async (...refs: DiagramRef[]) => {
    visual.select(refs);
    await settle();
  };
  const pointer = (
    target: Element,
    type: string,
    x: number,
    y: number,
    init: MouseEventInit = {},
  ) =>
    target.dispatchEvent(
      new MouseEvent(type, {
        clientX: x,
        clientY: y,
        button: 0,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  const key = (target: Element, name: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', {
      key: name,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    return event;
  };
  const lines = () => store.code().split('\n');

  it('draws nothing over a diagram that cannot be edited on the canvas', async () => {
    await opened('classDiagram\n  class Animal\n');
    expect(layer().children.length).toBe(0);
  });

  it('gives thin lines a wide copy to click on', async () => {
    await opened();
    const hits = all('.hit');
    expect(hits.map((hit) => hit.getAttribute('data-visual-ref'))).toEqual([
      'edge:L_A_B_0',
      'edge:L_B_C_0',
    ]);
    expect(hits[0].getAttribute('d')).toBe('M0,0L10,10');
    // The drawing is for the eyes; the names of things are in the toolbar.
    expect(layer().querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('copies the lifelines of a sequence diagram as well as its arrows', async () => {
    await opened(SEQUENCE);
    expect(
      all('.hit').map(
        (hit) =>
          `${hit.getAttribute('data-visual-ref')}#${hit.getAttribute('data-visual-part')}`,
      ),
    ).toEqual(['participant:A#1', 'participant:B#1', 'message:0#0']);
    // A <line> is copied as a path.
    expect(all('.hit')[0].getAttribute('d')).toBe('M0,0L0,100');
  });

  it('selects what is clicked on the canvas', async () => {
    await opened();
    const target = drawn(node('B'));
    pointer(target, 'pointerdown', 300, 300);
    pointer(target, 'pointerup', 300, 300);
    await settle();
    expect(visual.selected()?.name).toBe('Node “Ok?”');
    expect(all('.outline').length).toBe(1);

    // A wide copy of an edge stands for the edge.
    const copy = all('.hit')[1];
    pointer(copy, 'pointerdown', 320, 320);
    pointer(copy, 'pointerup', 320, 320);
    await settle();
    expect(visual.selected()?.ref).toEqual(edge('L_B_C_0'));
  });

  it('outlines a selected node where it is drawn, whatever the zoom', async () => {
    await opened();
    // A 400 × 200 diagram fitted into 1000 × 600: moved to (200, 150) and
    // drawn at 150 %.
    boxes.set(layer(), rect(200, 150, 0, 0));
    boxes.set(drawn(node('A')), rect(260, 210, 150, 60));
    await select(node('A'));
    const [outline] = all('.outline');
    expect(outline.style.left).toBe('40px');
    expect(outline.style.top).toBe('40px');
    expect(outline.style.width).toBe('100px');
    expect(outline.style.height).toBe('40px');
    expect(outline.classList.contains('is-hint')).toBe(false);
  });

  it('offers four handles to connect from the one selected element', async () => {
    await opened();
    boxes.set(layer(), rect(200, 150, 0, 0));
    boxes.set(drawn(node('A')), rect(260, 210, 150, 60));
    await select(node('A'));
    expect(
      all('.handle').map((handle) => [handle.style.left, handle.style.top]),
    ).toEqual([
      ['90px', '40px'],
      ['140px', '60px'],
      ['90px', '80px'],
      ['40px', '60px'],
    ]);
    // For the pointer only: the same can be done from the toolbar.
    expect(all('.handle')[0].getAttribute('aria-hidden')).toBe('true');

    await select(node('A'), node('B'));
    expect(all('.outline').length).toBe(2);
    expect(all('.handle').length).toBe(0);
  });

  it('highlights a selected edge along its line', async () => {
    await opened();
    await select(edge('L_A_B_0'));
    expect(all('.stroke').length).toBe(1);
    expect(all('.stroke')[0].getAttribute('d')).toBe('M0,0L10,10');
    expect(all('.outline').length).toBe(0);
    // An edge is not where another edge starts.
    expect(all('.handle').length).toBe(0);
  });

  it('points out what the caret in the code is on', async () => {
    await opened();
    visual.hintAt(FLOW.indexOf('Ok?'));
    await settle();
    expect(all('.outline.is-hint').length).toBe(1);

    visual.hintAt(FLOW.indexOf('-->|Yes|') + 1);
    await settle();
    expect(all('.outline').length).toBe(0);
    expect(all('.stroke.is-hint').length).toBe(1);

    // What is selected is marked as selected, not pointed at as well.
    await select(edge('L_B_C_0'));
    expect(all('.stroke').length).toBe(1);
    expect(all('.stroke.is-hint').length).toBe(0);
  });

  it('opens a field with the text of what is double-clicked', async () => {
    await opened();
    const target = drawn(node('A'));
    pointer(target, 'pointerdown', 300, 300);
    pointer(target, 'pointerup', 300, 300);
    pointer(viewport(), 'dblclick', 300, 300);
    await settle();
    expect(field()?.value).toBe('Start');
    expect(field()?.getAttribute('aria-label')).toBe('Text of Node “Start”');
    expect(document.activeElement).toBe(field());
    // Ready to be typed over.
    expect(field()?.selectionStart).toBe(0);
    expect(field()?.selectionEnd).toBe(5);
    // While typing, there is nothing to drag a connection from.
    expect(all('.handle').length).toBe(0);
  });

  it('writes the text on Enter and gives the keyboard back to the canvas', async () => {
    await opened();
    visual.editText(node('A'));
    await settle();
    const input = field() as HTMLTextAreaElement;
    input.value = 'Begin';
    const event = key(input, 'Enter');
    expect(event.defaultPrevented).toBe(true);
    await settle();
    expect(lines()[1]).toBe('  A[Begin] --> B{Ok?}');
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(viewport());
  });

  it('starts a new line on Shift+Enter', async () => {
    await opened();
    visual.editText(node('A'));
    await settle();
    const input = field() as HTMLTextAreaElement;
    expect(key(input, 'Enter', { shiftKey: true }).defaultPrevented).toBe(
      false,
    );
    input.value = 'Begin\nhere';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    expect(field()?.rows).toBe(2);
    key(input, 'Enter');
    await settle();
    expect(lines()[1]).toBe('  A["Begin<br/>here"] --> B{Ok?}');
  });

  it('leaves the text as it was on Escape', async () => {
    await opened();
    visual.editText(node('A'));
    await settle();
    const input = field() as HTMLTextAreaElement;
    input.value = 'Something else';
    const event = key(input, 'Escape');
    // (Not also "leave full screen" or "deselect".)
    expect(event.defaultPrevented).toBe(true);
    await settle();
    expect(store.code()).toBe(FLOW);
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(viewport());
  });

  it('keeps what was typed when the field is left', async () => {
    await opened();
    visual.editText(edge('L_A_B_0'));
    await settle();
    const input = field() as HTMLTextAreaElement;
    input.value = 'always';
    input.dispatchEvent(new FocusEvent('blur'));
    await settle();
    expect(lines()[1]).toBe('  A[Start] -->|always| B{Ok?}');
  });

  it('connects by dragging from a handle onto another element', async () => {
    await opened();
    boxes.set(drawn(node('A')), rect(100, 100, 60, 40));
    await select(node('A'));
    const [handle] = all('.handle');
    const target = drawn(node('C'));
    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: (x: number) => (x > 400 ? [target] : []),
    });

    const down = pointer(handle, 'pointerdown', 130, 100);
    expect(down).toBe(false); // Not also a pan of the canvas.
    pointer(handle, 'pointermove', 300, 200);
    await settle();
    expect(layer().querySelector('.rubber')).not.toBeNull();
    expect(all('.outline.is-target').length).toBe(0);

    pointer(handle, 'pointermove', 450, 300);
    await settle();
    // Where the connection would land lights up.
    expect(all('.outline.is-target').length).toBe(1);

    pointer(handle, 'pointerup', 450, 300);
    await settle();
    expect(lines()).toContain('  A --> C');
    expect(layer().querySelector('.rubber')).toBeNull();
    expect(visual.selected()?.ref).toEqual(edge('L_A_C_0'));
  });

  it('adds nothing when a connection is dropped on nothing', async () => {
    await opened();
    await select(node('A'));
    const [handle] = all('.handle');
    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [],
    });
    pointer(handle, 'pointerdown', 10, 10);
    pointer(handle, 'pointermove', 90, 90);
    pointer(handle, 'pointerup', 90, 90);
    await settle();
    expect(store.code()).toBe(FLOW);
    expect(visual.selected()?.ref).toEqual(node('A'));
  });

  it('draws a message from one lifeline to another', async () => {
    await opened(SEQUENCE);
    await select({ type: 'participant', id: 'B' });
    const [handle] = all('.handle');
    // Dropped beside Alice's lifeline, on the wide copy of it.
    const copy = all('.hit')[0];
    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [copy],
    });
    pointer(handle, 'pointerdown', 10, 10);
    pointer(handle, 'pointermove', 90, 90);
    pointer(handle, 'pointerup', 90, 90);
    await settle();
    expect(lines()).toContain('  B->>A: Message');
    // …and its words are asked for at once.
    expect(field()?.value).toBe('Message');
  });

  it('offers a viewer nothing to click or drag', async () => {
    await opened(FLOW, { role: 'viewer' });
    const target = drawn(node('A'));
    pointer(target, 'pointerdown', 300, 300);
    pointer(target, 'pointerup', 300, 300);
    await settle();
    expect(all('.hit').length).toBe(0);
    expect(all('.outline').length).toBe(0);
    expect(all('.handle').length).toBe(0);
  });
});
