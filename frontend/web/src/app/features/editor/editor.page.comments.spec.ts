import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  AccessRole,
  CommentAnchorDto,
  CommentPersonDto,
  CommentThreadDto,
  CreateCommentThreadDto,
} from '@freagram/shared';
import { CommentsApi } from '../../core/api/comments.api';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { EditorPage } from './editor.page';
import { FakeRenderer, aDiagram, aDrawing } from './testing';

const FLOW = [
  'flowchart TD',
  '  A[Start] --> B[Review]',
  '  B --> C[Done]',
  '',
].join('\n');

const BOB: CommentPersonDto = { userId: 'u2', name: 'Bob', avatarUrl: null };
const EDDIE: CommentPersonDto = {
  userId: 'u3',
  name: 'Eddie Ito',
  avatarUrl: null,
};

function aThread(
  id: string,
  anchor: CommentAnchorDto | null,
  body = 'Who reviews this?',
  overrides: Partial<CommentThreadDto> = {},
): CommentThreadDto {
  return {
    id,
    anchor,
    resolvedAt: null,
    resolvedBy: null,
    comments: [
      {
        id,
        author: BOB,
        body,
        createdAt: '2026-01-02T00:00:00.000Z',
        editedAt: null,
      },
    ],
    ...overrides,
  };
}

/** The comments API, kept in memory. */
class FakeCommentsApi implements Partial<CommentsApi> {
  threads: CommentThreadDto[] = [];
  readonly created: CreateCommentThreadDto[] = [];
  people = vi.fn(async () => [BOB, EDDIE]);

  list = vi.fn(async () => structuredClone(this.threads));

  create = vi.fn(async (_diagramId: string, body: CreateCommentThreadDto) => {
    this.created.push(body);
    const thread = aThread(
      `t${this.threads.length + 1}`,
      body.anchor ?? null,
      body.body,
    );
    this.threads.push(thread);
    return structuredClone(thread);
  });

  resolve = vi.fn(async (_diagramId: string, id: string, resolved: boolean) => {
    const thread = this.threads.find((one) => one.id === id);
    if (!thread) throw new Error('no such thread');
    thread.resolvedAt = resolved ? '2026-01-03T00:00:00.000Z' : null;
    thread.resolvedBy = resolved ? BOB : null;
    return structuredClone(thread);
  });
}

/** jsdom has no layout engine; CodeMirror and the canvas both need one. */
function installLayoutStubs() {
  const box = (width: number, height: number) =>
    ({
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: [][Symbol.iterator],
    }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => box(0, 0);
  // The parts of a drawing have a size, so that markers can be put on them.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      return this.closest('svg') ? box(40, 20) : box(0, 0);
    },
  );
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

/** Comments on a diagram, as they appear in the editor. */
describe('EditorPage: comments', () => {
  let fixture: ComponentFixture<EditorPage>;
  let backend: HttpTestingController;
  let element: HTMLElement;
  let api: FakeCommentsApi;

  const settle = async () => {
    for (let round = 0; round < 4; round++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  };
  const button = (label: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find(
      (one) =>
        one.textContent?.trim() === label ||
        one.getAttribute('aria-label') === label,
    );
  const toggle = () =>
    element.querySelector<HTMLButtonElement>(
      '.comments-toggle',
    ) as HTMLButtonElement;
  const panel = () => element.querySelector('fg-comments-panel');
  const pins = () =>
    [...element.querySelectorAll('fg-comment-pins .pin')].map((pin) =>
      pin.textContent?.trim(),
    );
  const drawnNode = (id: string) =>
    element.querySelector(
      `fg-diagram-canvas .surface g.node[id*="-flowchart-${id}-"]`,
    ) as Element;
  const click = async (target: Element) => {
    for (const type of ['pointerdown', 'pointerup']) {
      target.dispatchEvent(
        new MouseEvent(type, {
          clientX: 10,
          clientY: 10,
          button: 0,
          bubbles: true,
        }),
      );
    }
    await settle();
  };
  const type = async (field: HTMLTextAreaElement, text: string) => {
    field.value = text;
    field.setSelectionRange(text.length, text.length);
    field.dispatchEvent(new Event('input'));
    await settle();
  };

  async function open(
    role: AccessRole = 'commenter',
    threads: CommentThreadDto[] = [],
  ) {
    installLayoutStubs();
    localStorage.clear();
    api = new FakeCommentsApi();
    api.threads = threads;
    const renderer = new FakeRenderer();
    renderer.outcome = (source) => aDrawing(source);
    await TestBed.configureTestingModule({
      imports: [EditorPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CommentsApi, useValue: api },
        { provide: MermaidRenderer, useValue: renderer },
      ],
    }).compileComponents();
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EditorPage);
    fixture.componentRef.setInput('id', 'd1');
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    backend
      .expectOne('/api/v1/diagrams/d1')
      .flush(aDiagram({ code: FLOW, role, ownerName: 'Alice' }));
    await settle();
    await settle();
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows how many threads are open, and a marker on the part each is about', async () => {
    await open('viewer', [
      aThread('t1', { type: 'node', id: 'B', label: 'Review' }),
      aThread('t2', null, 'Looks good'),
      aThread('t3', { type: 'node', id: 'C', label: 'Done' }, 'Old', {
        resolvedAt: '2026-01-03T00:00:00.000Z',
      }),
    ]);
    expect(toggle().textContent).toContain('2');
    // Open threads on a part: one marker each, numbered as in the list.
    expect(pins()).toEqual(['1']);
  });

  it('lets somebody who may only look read the comments, and nothing more', async () => {
    await open('viewer', [
      aThread('t1', { type: 'node', id: 'B', label: 'Review' }),
    ]);
    toggle().click();
    await settle();

    expect(panel()?.textContent).toContain('Who reviews this?');
    expect(panel()?.textContent).toContain('Bob');
    expect(button('New')).toBeUndefined();
    expect(button('Reply')).toBeUndefined();
    expect(button('Resolve')).toBeUndefined();
  });

  it('comments on the part that is clicked next', async () => {
    await open('commenter');
    toggle().click();
    await settle();
    button('New')?.click();
    await settle();
    expect(panel()?.textContent).toContain('Click a box, arrow or participant');

    await click(drawnNode('B'));
    expect(panel()?.textContent).toContain('On Node “Review”');

    const field = panel()?.querySelector('textarea') as HTMLTextAreaElement;
    await type(field, 'Who reviews this?');
    button('Comment')?.click();
    await settle();

    expect(api.created).toEqual([
      {
        body: 'Who reviews this?',
        anchor: { type: 'node', id: 'B', label: 'Review' },
        mentions: [],
      },
    ]);
    expect(panel()?.textContent).toContain('Who reviews this?');
    expect(pins()).toEqual(['1']);
    // Clicking the drawing again just looks at it.
    await click(drawnNode('C'));
    expect(api.created).toHaveLength(1);
  });

  it('comments on the whole diagram, or not at all', async () => {
    await open('commenter');
    toggle().click();
    await settle();
    button('New')?.click();
    await settle();
    button('On the whole diagram')?.click();
    await settle();
    expect(panel()?.querySelector('.draft__where')?.textContent).toContain(
      'On the whole diagram',
    );
    button('Cancel')?.click();
    await settle();
    expect(panel()?.querySelector('textarea')).toBeNull();
  });

  it('offers the people who can open the diagram after @, and tells the server whom', async () => {
    await open('commenter');
    toggle().click();
    await settle();
    button('New')?.click();
    await settle();
    button('On the whole diagram')?.click();
    await settle();

    const field = panel()?.querySelector('textarea') as HTMLTextAreaElement;
    await type(field, 'Thanks @ed');
    const options = [...(panel()?.querySelectorAll('[role="option"]') ?? [])];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      'Eddie Ito',
    ]);
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    await settle();
    expect(field.value).toBe('Thanks @Eddie Ito ');

    field.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        bubbles: true,
      }),
    );
    await settle();
    expect(api.created[0]).toMatchObject({
      body: 'Thanks @Eddie Ito',
      anchor: null,
      mentions: ['u3'],
    });
  });

  it('finds a part again by its text, and says when it is gone', async () => {
    await open('viewer', [
      // The node was "R" when the thread began; it is "B" now.
      aThread('t1', { type: 'node', id: 'R', label: 'Review' }),
      aThread('t2', { type: 'node', id: 'X', label: 'Ship it' }),
    ]);
    expect(pins()).toEqual(['1']);
    toggle().click();
    await settle();
    const threads = [...(panel()?.querySelectorAll('.thread') ?? [])];
    expect(threads[0].textContent).not.toContain('No longer in the drawing');
    expect(threads[1].textContent).toContain('No longer in the drawing');
    expect(threads[1].textContent).toContain('Box “Ship it”');
  });

  it('resolves a thread, which takes its marker away', async () => {
    await open('commenter', [
      aThread('t1', { type: 'node', id: 'B', label: 'Review' }),
    ]);
    toggle().click();
    await settle();
    button('Resolve')?.click();
    await settle();

    expect(api.resolve).toHaveBeenCalledWith('d1', 't1', true);
    expect(panel()?.textContent).toContain('No comments yet.');
    expect(pins()).toEqual([]);
    expect(toggle().textContent).not.toContain('1');

    button('Resolved 1')?.click();
    await settle();
    expect(panel()?.textContent).toContain('Resolved by Bob');
  });

  it('takes turns with the version history at the side', async () => {
    await open('owner');
    toggle().click();
    await settle();
    expect(panel()).not.toBeNull();

    button('Version history')?.click();
    await settle();
    expect(panel()).toBeNull();
    backend
      .match(() => true)
      .forEach((request) => request.flush({ items: [], total: 0 }));
  });
});
