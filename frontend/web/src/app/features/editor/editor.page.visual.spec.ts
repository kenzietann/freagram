import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { EditorView } from '@codemirror/view';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DiagramDto } from '@freagram/shared';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { EditorPage } from './editor.page';
import { FakeRenderer, aDiagram, aDrawing, noComments } from './testing';

const FLOW = [
  'flowchart TD',
  '  A[Start] --> B{Ok?}',
  '  B -->|Yes| C[Done]',
  '',
].join('\n');

/** jsdom has no layout engine; CodeMirror and the canvas both need one. */
function installLayoutStubs() {
  const rect = {
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  };
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: [][Symbol.iterator],
    }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => rect as DOMRect;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {
        /* no layout in jsdom */
      }
      unobserve(): void {
        /* no layout in jsdom */
      }
      disconnect(): void {
        /* no layout in jsdom */
      }
    },
  );
  HTMLElement.prototype.setPointerCapture ??= () => undefined;
  HTMLElement.prototype.releasePointerCapture ??= () => undefined;
  HTMLElement.prototype.hasPointerCapture ??= () => false;
  Object.defineProperty(MouseEvent.prototype, 'pointerId', {
    value: 1,
    configurable: true,
  });
}

/**
 * The editor page with the visual editor in it: what is done on the canvas
 * arrives in the code, and the other way round.
 */
describe('EditorPage: editing on the canvas', () => {
  let fixture: ComponentFixture<EditorPage>;
  let backend: HttpTestingController;
  let element: HTMLElement;

  const settle = async () => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  };
  const editorView = () => {
    const dom = element.querySelector<HTMLElement>('.cm-editor');
    const view = dom && EditorView.findFromDOM(dom);
    if (!view) throw new Error('code editor not mounted');
    return view;
  };
  const code = () => editorView().state.doc.toString();
  const viewport = () =>
    element.querySelector<HTMLElement>(
      'fg-diagram-canvas .viewport',
    ) as HTMLElement;
  const tools = () =>
    [...element.querySelectorAll('fg-visual-toolbar .bar button')].map(
      (button) => button.getAttribute('aria-label'),
    );
  const tool = (label: string) =>
    element.querySelector<HTMLButtonElement>(
      `fg-visual-toolbar button[aria-label="${label}"]`,
    ) as HTMLButtonElement;
  /** The node Mermaid drew under an id. */
  const drawnNode = (id: string) =>
    element.querySelector(
      `fg-diagram-canvas .surface g.node[id*="-flowchart-${id}-"]`,
    ) as Element;
  const click = async (target: Element, init: MouseEventInit = {}) => {
    for (const type of ['pointerdown', 'pointerup']) {
      target.dispatchEvent(
        new MouseEvent(type, {
          clientX: 50,
          clientY: 50,
          button: 0,
          bubbles: true,
          ...init,
        }),
      );
    }
    await settle();
  };
  const press = async (
    target: Element,
    key: string,
    init: KeyboardEventInit = {},
  ) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    await settle();
    return event;
  };
  const marked = () =>
    [...editorView().contentDOM.querySelectorAll('.cm-fg-selected')]
      .map((mark) => mark.textContent)
      .join('');

  async function open(diagram: DiagramDto = aDiagram({ code: FLOW })) {
    installLayoutStubs();
    localStorage.clear();
    const renderer = new FakeRenderer();
    renderer.outcome = (source) => aDrawing(source);
    await TestBed.configureTestingModule({
      imports: [EditorPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        noComments(),
        { provide: MermaidRenderer, useValue: renderer },
      ],
    }).compileComponents();
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EditorPage);
    fixture.componentRef.setInput('id', 'd1');
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    backend.expectOne('/api/v1/diagrams/d1').flush(diagram);
    await settle();
    await settle();
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('puts the tools of the visual editor on the canvas', async () => {
    await open();
    expect(tools()).toEqual(['Add node', 'Select']);
    expect(
      element.querySelector('fg-diagram-canvas fg-visual-layer'),
    ).not.toBeNull();
  });

  it('has no tools for somebody who may only look', async () => {
    await open(aDiagram({ code: FLOW, role: 'viewer' }));
    expect(tools()).toEqual([]);
    await click(drawnNode('A'));
    expect(marked()).toBe('');
  });

  it('marks in the code what is selected on the canvas', async () => {
    await open();
    await click(drawnNode('B'));
    expect(tools()).toContain('Shape');
    expect(marked()).toBe('B{Ok?}');

    await click(drawnNode('A'), { shiftKey: true });
    expect(tools()).toEqual(['Add node', 'Select', 'Group', 'Delete']);
    // Two things: no one place in the code to point at.
    expect(marked()).toBe('');

    await click(viewport());
    expect(tools()).toEqual(['Add node', 'Select']);
  });

  it('points out on the canvas what the caret in the code is on', async () => {
    await open();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    editorView().focus();
    editorView().dispatch({
      selection: { anchor: FLOW.indexOf('Done') },
      userEvent: 'select',
    });
    await settle();
    expect(
      element.querySelectorAll('fg-visual-layer .outline.is-hint').length,
    ).toBe(1);
  });

  it('writes what is done on the canvas into the code, to be saved like typing', async () => {
    await open();
    await click(drawnNode('C'));
    await press(viewport(), 'Delete');
    expect(code()).toBe('flowchart TD\n  A[Start] --> B{Ok?}\n');
    expect(
      element.querySelector('fg-save-status')?.textContent?.trim(),
    ).not.toBe('Saved');
    expect(drawnNode('C')).toBeNull();
  });

  it('undoes and redoes from the canvas what was done there', async () => {
    await open();
    await click(drawnNode('C'));
    await press(viewport(), 'Delete');
    expect(code()).not.toContain('Done');

    const undo = await press(viewport(), 'z', { ctrlKey: true });
    expect(undo.defaultPrevented).toBe(true);
    expect(code()).toBe(FLOW);
    expect(drawnNode('C')).not.toBeNull();

    await press(viewport(), 'z', { ctrlKey: true, shiftKey: true });
    expect(code()).not.toContain('Done');
    await press(viewport(), 'z', { metaKey: true });
    expect(code()).toBe(FLOW);
    await press(viewport(), 'y', { ctrlKey: true });
    expect(code()).not.toContain('Done');
  });

  it('starts typing a text with Enter, and lets go of the selection with Escape', async () => {
    await open();
    await click(drawnNode('A'));
    const enter = await press(viewport(), 'Enter');
    expect(enter.defaultPrevented).toBe(true);
    const field = element.querySelector<HTMLTextAreaElement>(
      'fg-visual-layer .field',
    );
    expect(field?.value).toBe('Start');

    await press(field as Element, 'Escape');
    expect(element.querySelector('fg-visual-layer .field')).toBeNull();
    expect(tools()).toContain('Shape');
    await press(viewport(), 'Escape');
    expect(tools()).toEqual(['Add node', 'Select']);
  });

  it('obeys Delete and undo on a tool too, but leaves Enter to the tool', async () => {
    await open();
    document.body.appendChild(element);
    await click(drawnNode('C'));
    tool('Shape').focus();

    // Enter on a button presses the button: it must not start renaming.
    const enter = await press(tool('Shape'), 'Enter');
    expect(enter.defaultPrevented).toBe(false);
    expect(element.querySelector('fg-visual-layer .field')).toBeNull();

    await press(tool('Shape'), 'Delete');
    expect(code()).not.toContain('Done');
    // The tool went with the node: the canvas has the keyboard now.
    expect(document.activeElement).toBe(viewport());

    tool('Select').focus();
    await press(tool('Select'), 'z', { ctrlKey: true });
    expect(code()).toBe(FLOW);
    expect(document.activeElement).toBe(tool('Select'));
    element.remove();
  });

  it('leaves keys alone that are typed somewhere else on the page', async () => {
    await open();
    await click(drawnNode('C'));
    const zoomIn = element.querySelector(
      'fg-diagram-canvas button[aria-label="Zoom in"]',
    ) as HTMLElement;
    await press(zoomIn, 'Delete');
    await press(element.querySelector('.title') as Element, 'Delete');
    await press(zoomIn, 'z', { ctrlKey: true });
    expect(code()).toBe(FLOW);
  });
});
