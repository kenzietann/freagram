import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { EditorView } from '@codemirror/view';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DiagramDto, DiagramVersionDto } from '@freagram/shared';
import { CollabConnector } from '../../core/collab/collab-session';
import { FakeCollabConnector, aCollabUser } from '../../core/collab/testing';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { EditorPage } from './editor.page';
import { EditorStore } from './editor.store';
import { FakeRenderer, aDiagram, noComments } from './testing';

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
}

const CODE = 'flowchart TD\n  A --> B\n';

describe('EditorPage, editing live', () => {
  let fixture: ComponentFixture<EditorPage>;
  let backend: HttpTestingController;
  let connector: FakeCollabConnector;
  let renderer: FakeRenderer;
  let element: HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const editorView = () => {
    const dom = element.querySelector<HTMLElement>('.cm-editor');
    const view = dom && EditorView.findFromDOM(dom);
    if (!view) throw new Error('code editor not mounted');
    return view;
  };
  const shown = () => editorView().state.doc.toString();
  const type = async (insert: string) => {
    const view = editorView();
    view.dispatch({ changes: { from: view.state.doc.length, insert } });
    await settle();
  };
  const saveStatus = () =>
    element.querySelector('fg-save-status')?.textContent?.trim();
  const session = () => connector.session;
  const store = () => fixture.debugElement.injector.get(EditorStore);

  /** Opens the page; the shared document has not arrived yet. */
  async function open(diagram: DiagramDto = aDiagram({ code: CODE })) {
    installLayoutStubs();
    localStorage.clear();
    renderer = new FakeRenderer();
    connector = new FakeCollabConnector();
    await TestBed.configureTestingModule({
      imports: [EditorPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        noComments(),
        { provide: MermaidRenderer, useValue: renderer },
        { provide: CollabConnector, useValue: connector },
      ],
    }).compileComponents();
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EditorPage);
    fixture.componentRef.setInput('id', 'd1');
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();

    // Exactly one request for the diagram — opening the shared document
    // must not be a reason to ask again.
    backend.expectOne('/api/v1/diagrams/d1').flush(diagram);
    await settle();
    await settle();
  }

  /** …and with the shared document in place. */
  async function live(diagram?: DiagramDto, sharedCode = CODE) {
    await open(diagram);
    session().serverSyncs(sharedCode);
    await settle();
    await settle();
  }

  afterEach(() => {
    backend.verify();
    vi.unstubAllGlobals();
  });

  it('shows what is stored while it connects, and cannot be typed in yet', async () => {
    await open();
    expect(saveStatus()).toBe('Connecting…');
    expect(shown()).toBe(CODE);
    expect(editorView().state.readOnly).toBe(true);
    expect(
      element.querySelector('fg-diagram-canvas .surface svg'),
    ).not.toBeNull();
    expect(connector.sessions).toHaveLength(1);
  });

  it('becomes editable once the shared document is here', async () => {
    await live(undefined, `${CODE}  B --> C\n`);
    expect(saveStatus()).toBe('Saved');
    expect(editorView().state.readOnly).toBe(false);
    // The shared text, which was ahead of what had been stored.
    expect(shown()).toBe(`${CODE}  B --> C\n`);
  });

  it('sends what is typed to everyone, and does not save it a second time', async () => {
    await live();
    await type('  B --> C\n');

    expect(session().serverText).toBe(`${CODE}  B --> C\n`);
    expect(saveStatus()).toBe('Saving…');

    session().serverSaves(2);
    await settle();
    expect(saveStatus()).toBe('Saved');
    // `backend.verify()` proves no request was made.
  });

  it('shows what others type, in the editor and on the canvas', async () => {
    await live();
    session().someoneTypes('  B --> C\n');
    await settle();

    expect(shown()).toBe(`${CODE}  B --> C\n`);
    await vi.waitFor(() =>
      expect(renderer.calls.at(-1)?.code).toBe(`${CODE}  B --> C\n`),
    );
  });

  it('shows who else is here', async () => {
    await live();
    expect(element.querySelector('fg-presence .faces')).toBeNull();

    session().someoneIs(aCollabUser({ id: 'u2', name: 'Grace Hopper' }));
    session().someoneIs(
      aCollabUser({ id: 'u3', name: 'Alan Turing', canEdit: false }),
    );
    await settle();

    const people = element.querySelector('fg-presence .faces');
    expect(people?.getAttribute('aria-label')).toBe(
      'Alan Turing and Grace Hopper are also here',
    );
    expect(people?.querySelectorAll('.faces__face')).toHaveLength(2);
  });

  it('follows a title, theme and layout changed by somebody else', async () => {
    await live();
    session().serverSays({ title: 'Checkout v2', layout: 'dagre' });
    await settle();
    await settle();

    expect(element.querySelector<HTMLInputElement>('.title')?.value).toBe(
      'Checkout v2',
    );
    expect(document.title).toBe('Checkout v2 — Freagram');
    expect(renderer.calls.at(-1)?.layout).toBe('dagre');
  });

  it('says so while the connection is down, and what that means', async () => {
    await live();
    session().connectionDrops();
    await settle();
    expect(saveStatus()).toBe('Offline — reconnecting…');

    await type('x');
    expect(saveStatus()).toBe('Offline — not saved yet');
    // Nothing to retry by hand: reconnecting is automatic.
    expect(element.querySelector('fg-save-status button')).toBeNull();

    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(true);

    session().connectionReturns();
    session().serverSaves(2);
    await settle();
    expect(saveStatus()).toBe('Saved');
    expect(session().serverText).toBe(`${CODE}x`);
  });

  it('does not hold anyone back from leaving while a save is merely on its way', async () => {
    await live();
    await type('x');
    expect(saveStatus()).toBe('Saving…');

    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(false);
  });

  it('asks for a point in the history when Ctrl+S is pressed', async () => {
    await live();
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 's',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();

    const request = backend.expectOne('/api/v1/diagrams/d1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ checkpoint: true });
    request.flush(aDiagram({ code: CODE }));
    await settle();
  });

  it('lets a viewer watch live, read-only', async () => {
    await live(aDiagram({ code: CODE, role: 'viewer', ownerName: 'Grace' }));
    expect(session().canEdit).toBe(false);
    expect(saveStatus()).toBe('View only');
    expect(editorView().state.readOnly).toBe(true);

    session().someoneTypes('  B --> C\n');
    await settle();
    expect(shown()).toBe(`${CODE}  B --> C\n`);

    session().connectionDrops();
    await settle();
    expect(saveStatus()).toBe('Offline — reconnecting…');
  });

  it('shows a past version without it leaking into the shared document', async () => {
    await live();
    const past: DiagramVersionDto = {
      id: 'v1',
      diagramId: 'd1',
      version: 1,
      title: 'Checkout flow',
      reason: 'edit',
      via: 'web',
      authorName: 'Ada Lovelace',
      authorUserId: 'u1',
      sizeBytes: 10,
      createdAt: '2026-01-01T00:00:00.000Z',
      isCurrent: false,
      code: 'flowchart TD\n  Old --> Version\n',
    };

    store().showPreview(past);
    await settle();
    expect(shown()).toBe(past.code);
    expect(editorView().state.readOnly).toBe(true);
    expect(session().serverText).toBe(CODE);

    session().someoneTypes('  B --> C\n');
    await settle();
    expect(shown()).toBe(past.code);

    store().showPreview(null);
    await settle();
    expect(shown()).toBe(`${CODE}  B --> C\n`);
    expect(session().serverText).toBe(`${CODE}  B --> C\n`);
    expect(editorView().state.readOnly).toBe(false);
  });

  it('closes the shared document when the page is left', async () => {
    await live();
    const open = session();
    fixture.destroy();
    expect(open.destroyed).toBe(true);
  });
});
