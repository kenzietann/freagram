import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { EditorView } from '@codemirror/view';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DiagramDto, UserDto } from '@freagram/shared';
import { DiagramAssistant } from '../../core/ai/assistant';
import {
  FakeAssistant,
  TEST_AI_KEY,
  aDiagramReply,
} from '../../core/ai/testing';
import { AuthService } from '../../core/auth/auth.service';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { EditorPage } from './editor.page';
import { FakeRenderer, aDiagram, noComments } from './testing';

const FLOW = 'flowchart TD\n  A[Start] --> B[Done]\n';
const BETTER = 'flowchart TD\n  A[Start] --> R[Review]\n  R --> B[Done]\n';

const user: UserDto = {
  id: 'u1',
  email: 'ada@example.test',
  name: 'Ada',
  username: null,
  hasPassword: false,
  emailVerified: true,
  avatarUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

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

/**
 * The editor page with the assistant in it: asked from the canvas or from
 * the error panel, answered as a proposal, applied only when accepted.
 */
describe('EditorPage: the assistant', () => {
  let fixture: ComponentFixture<EditorPage>;
  let backend: HttpTestingController;
  let element: HTMLElement;
  let claude: FakeAssistant;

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
  const prompt = () =>
    element.querySelector<HTMLTextAreaElement>(
      'fg-diagram-canvas #assistant-prompt',
    );
  const review = () =>
    document.querySelector<HTMLElement>('fg-proposal-dialog');
  const buttonSaying = (root: ParentNode | null, text: string) =>
    [...(root?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
      (candidate) => candidate.textContent?.trim() === text,
    );
  const ask = async (text: string) => {
    const field = prompt() as HTMLTextAreaElement;
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();
    await settle();
  };

  async function open(diagram: DiagramDto = aDiagram({ code: FLOW })) {
    installLayoutStubs();
    localStorage.clear();
    localStorage.setItem('freagram.ai.key.u1', TEST_AI_KEY);
    claude = new FakeAssistant();
    await TestBed.configureTestingModule({
      imports: [EditorPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        noComments(),
        { provide: MermaidRenderer, useValue: new FakeRenderer() },
        { provide: DiagramAssistant, useValue: claude },
        { provide: AuthService, useValue: { user: signal(user) } },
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
    // The key, the request and the answer are between the browser and
    // Anthropic: Freagram's own API heard of none of it.
    backend.verify();
    vi.unstubAllGlobals();
    localStorage.clear();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  it('puts the prompt box on the canvas of a diagram that can be edited', async () => {
    await open();
    expect(prompt()?.placeholder).toBe('Describe a diagram or a change…');
  });

  it('has no assistant for somebody who may only look', async () => {
    await open(
      aDiagram({ code: 'flowchart TD\n  A --> oops\n', role: 'viewer' }),
    );
    expect(prompt()).toBeNull();
    expect(buttonSaying(element.querySelector('.problem'), 'Fix with AI')).toBe(
      undefined,
    );
  });

  it('applies what the assistant proposes only once it is accepted, as one step to undo', async () => {
    await open();
    claude.willAnswer(aDiagramReply(BETTER, 'Added a review step.'));
    await ask('Add a review step');

    expect(claude.asked[0]).toMatchObject({
      prompt: 'Add a review step',
      code: FLOW,
      key: TEST_AI_KEY,
    });
    expect(review()).not.toBeNull();
    expect(code()).toBe(FLOW);

    buttonSaying(review(), 'Accept')?.click();
    await settle();
    expect(review()).toBeNull();
    expect(code()).toBe(BETTER);
    expect(
      element
        .querySelector('fg-diagram-canvas .surface svg')
        ?.getAttribute('data-label'),
    ).toBe(BETTER);

    // Like anything else that was done to the diagram, it can be taken back.
    editorView().contentDOM.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();
    expect(code()).toBe(FLOW);
  });

  it('leaves the diagram as it is when the proposal is rejected', async () => {
    await open();
    claude.willAnswer(aDiagramReply(BETTER));
    await ask('Add a review step');
    buttonSaying(review(), 'Reject')?.click();
    await settle();
    expect(code()).toBe(FLOW);
    expect(element.querySelector('fg-save-status')?.textContent?.trim()).toBe(
      'Saved',
    );
  });

  it('offers to fix a syntax error where the error is shown', async () => {
    await open(aDiagram({ code: 'flowchart TD\n  A --> oops\n' }));
    const fix = buttonSaying(element.querySelector('.problem'), 'Fix with AI');
    expect(fix).toBeDefined();
    claude.willAnswer(aDiagramReply(FLOW, 'Fixed the arrow.'));
    fix?.click();
    await settle();
    await settle();

    expect(claude.asked[0]).toMatchObject({
      prompt: 'Fix the error so that the diagram renders. Change nothing else.',
      code: 'flowchart TD\n  A --> oops\n',
      error: { line: 2 },
    });
    expect(review()?.querySelector('.note')?.textContent).toBe(
      'Fixed the arrow.',
    );
    buttonSaying(review(), 'Accept')?.click();
    await settle();
    expect(code()).toBe(FLOW);
    expect(element.querySelector('.problem')).toBeNull();
  });
});
