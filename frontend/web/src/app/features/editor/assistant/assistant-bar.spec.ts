import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DiagramDto, UpdateDiagramDto, UserDto } from '@freagram/shared';
import { AssistantError, DiagramAssistant } from '../../../core/ai/assistant';
import {
  FakeAssistant,
  TEST_AI_KEY,
  aDiagramReply,
  aMessageReply,
} from '../../../core/ai/testing';
import { DiagramsApi } from '../../../core/api/diagrams.api';
import { AuthService } from '../../../core/auth/auth.service';
import { MermaidRenderer } from '../../../core/mermaid/mermaid-renderer';
import { EditorStore, RENDER_DEBOUNCE_MS } from '../editor.store';
import { FakeRenderer, aDiagram } from '../testing';
import { AssistantBar } from './assistant-bar';
import { AssistantStore } from './assistant.store';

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

describe('AssistantBar', () => {
  let fixture: ComponentFixture<AssistantBar>;
  let element: HTMLElement;
  let server: DiagramDto;
  let claude: FakeAssistant;
  let editor: EditorStore;
  let assistant: AssistantStore;

  const settle = async () => {
    for (let round = 0; round < 4; round++) {
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
    }
    fixture.detectChanges();
  };

  async function opened(code = FLOW, overrides: Partial<DiagramDto> = {}) {
    server = aDiagram({ code, ...overrides });
    await editor.load('d1');
    await settle();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    localStorage.setItem('freagram.ai.key.u1', TEST_AI_KEY);
    claude = new FakeAssistant();
    TestBed.configureTestingModule({
      imports: [AssistantBar],
      providers: [
        provideRouter([]),
        EditorStore,
        AssistantStore,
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
        { provide: MermaidRenderer, useValue: new FakeRenderer() },
        { provide: DiagramAssistant, useValue: claude },
        { provide: AuthService, useValue: { user: signal(user) } },
      ],
    });
    editor = TestBed.inject(EditorStore);
    assistant = TestBed.inject(AssistantStore);
    fixture = TestBed.createComponent(AssistantBar);
    element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);
  });

  afterEach(() => {
    element.remove();
    TestBed.resetTestingModule();
    vi.useRealTimers();
    localStorage.clear();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  const field = () =>
    element.querySelector<HTMLTextAreaElement>(
      '#assistant-prompt',
    ) as HTMLTextAreaElement;
  const button = (label: string) =>
    element.querySelector<HTMLButtonElement>(
      `button[aria-label="${label}"]`,
    ) as HTMLButtonElement;
  const status = () =>
    element
      .querySelector('.status')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim() ?? '';
  const type = async (text: string) => {
    field().value = text;
    field().dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  };
  const press = async (key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    field().dispatchEvent(event);
    await settle();
    return event;
  };
  /** The review of a proposal, wherever the page put it. */
  const review = () =>
    document.querySelector<HTMLElement>('fg-proposal-dialog');
  const reviewButton = (label: string) =>
    [...(review()?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
      (candidate) => candidate.textContent?.trim() === label,
    ) as HTMLButtonElement;

  it('is a labelled box to describe a diagram or a change in', async () => {
    await opened();
    expect(element.querySelector('section')?.getAttribute('aria-label')).toBe(
      'Diagram assistant',
    );
    expect(field().placeholder).toBe('Describe a diagram or a change…');
    expect(
      element.querySelector('label[for="assistant-prompt"]')?.textContent,
    ).toBe('Describe a diagram or a change');
    expect(field().getAttribute('aria-describedby')).toBe('assistant-hint');
    expect(element.querySelector('#assistant-hint')?.textContent).toContain(
      'go straight to Anthropic',
    );
    // Nothing to send yet. (Marked as unavailable, not switched off: a
    // button that is switched off drops the focus it holds.)
    expect(button('Ask the assistant').getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect(button('Ask the assistant').disabled).toBe(false);
    button('Ask the assistant').click();
    await settle();
    expect(claude.asked).toEqual([]);
  });

  it('is not there for somebody who may only look', async () => {
    await opened(FLOW, { role: 'viewer' });
    expect(element.querySelector('.assistant')).toBeNull();
  });

  it('says that it needs a key, and where to give it one', async () => {
    localStorage.clear();
    await opened();
    const hint = element.querySelector('#assistant-hint');
    expect(hint?.textContent).toContain('uses your own Anthropic API key');
    expect(hint?.querySelector('a')?.getAttribute('href')).toBe('/settings/ai');

    await type('A login flow');
    await press('Enter');
    expect(claude.asked).toEqual([]);
    expect(status()).toContain('Add your Anthropic API key in Settings');
    expect(element.querySelector('.note--failed a')?.getAttribute('href')).toBe(
      '/settings/ai',
    );
  });

  it('sends what is typed on Enter, and starts a new line on Shift + Enter', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.hold();
    await type('Add a review step');
    expect(
      button('Ask the assistant').getAttribute('aria-disabled'),
    ).toBeNull();

    const shifted = await press('Enter', { shiftKey: true });
    expect(shifted.defaultPrevented).toBe(false);
    expect(claude.asked).toEqual([]);

    const sent = await press('Enter');
    expect(sent.defaultPrevented).toBe(true);
    expect(claude.asked.map((request) => request.prompt)).toEqual([
      'Add a review step',
    ]);
    claude.release();
    await settle();
  });

  it('sends with the button as well', async () => {
    await opened();
    claude.willAnswer(aMessageReply('Which step?'));
    await type('Add a review step');
    button('Ask the assistant').click();
    await settle();
    expect(claude.asked).toHaveLength(1);
  });

  it('shows that it is waiting, and lets the wait be ended', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.progress = [1280];
    claude.hold();
    await type('Add a review step');
    await press('Enter');

    expect(status()).toContain('Claude Sonnet 5.5 is writing…');
    // The count is for the eyes only: read out, it would never stop.
    const count = element.querySelector('.note__count');
    expect(count?.textContent).toContain('1,280 characters');
    expect(count?.getAttribute('aria-hidden')).toBe('true');
    expect(element.querySelector('.status')?.getAttribute('role')).toBe(
      'status',
    );
    // What was asked stays to be read; it cannot be changed or sent again.
    expect(field().readOnly).toBe(true);
    expect(field().value).toBe('Add a review step');
    expect(button('Ask the assistant')).toBeNull();

    button('Stop').click();
    await settle();
    expect(claude.signal?.aborted).toBe(true);
    expect(status()).toBe('');
    expect(field().readOnly).toBe(false);
    expect(document.activeElement).toBe(field());
    claude.release();
    await settle();
    expect(review()).toBeNull();
  });

  it('keeps the focus on the button while it turns from asking to stopping and back', async () => {
    await opened();
    claude.willAnswer(aMessageReply('Which step?'));
    claude.hold();
    await type('Add a review step');
    const ask = button('Ask the assistant');
    ask.focus();
    ask.click();
    await settle();

    // The very same button, now for stopping: whoever pressed it with the
    // keyboard is still on it.
    expect(button('Stop')).toBe(ask);
    expect(document.activeElement).toBe(ask);

    claude.release();
    await settle();
    expect(button('Ask the assistant')).toBe(ask);
    expect(document.activeElement).toBe(ask);
  });

  it('ends the wait on Escape too', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.hold();
    await type('Add a review step');
    await press('Enter');
    const escape = await press('Escape');
    // (Not also "leave full screen", or whatever else Escape may mean.)
    expect(escape.defaultPrevented).toBe(false);
    expect(assistant.working()).toBe(false);
    claude.release();
    await settle();
  });

  it('shows what the assistant says when it draws nothing, until it is put away', async () => {
    await opened();
    claude.willAnswer(aMessageReply('Between which two steps?'));
    await type('Add a review step');
    await press('Enter');
    expect(status()).toBe('Between which two steps?');
    // The request is still there, to be made clearer.
    expect(field().value).toBe('Add a review step');

    button('Dismiss').click();
    await settle();
    expect(status()).toBe('');
  });

  it('says what went wrong, and sends key and model problems to Settings', async () => {
    await opened();
    claude.willAnswer(
      new AssistantError('busy', 'Anthropic is having trouble at the moment.'),
    );
    await type('Add a review step');
    await press('Enter');
    expect(status()).toBe('Anthropic is having trouble at the moment.');
    expect(element.querySelector('.note--failed a')).toBeNull();

    await press('Escape');
    expect(status()).toBe('');

    claude.willAnswer(
      new AssistantError('key', 'Anthropic did not accept this API key.'),
    );
    await press('Enter');
    await press('Enter');
    expect(status()).toContain('did not accept this API key');
    expect(element.querySelector('.note--failed a')?.textContent?.trim()).toBe(
      'Open AI settings',
    );
  });

  describe('a proposal', () => {
    async function proposed(note = 'Added a review step.') {
      await opened();
      claude.willAnswer(
        aDiagramReply(BETTER, note, { inputTokens: 1204, outputTokens: 310 }),
      );
      await type('Add a review step');
      await press('Enter');
    }

    it('opens for review: what was done, the diff, a preview and what it took', async () => {
      await proposed();
      const dialog = review() as HTMLElement;
      expect(dialog).not.toBeNull();
      expect(
        dialog.closest('[role="dialog"]')?.getAttribute('aria-labelledby'),
      ).toBe('proposal-title');
      expect(dialog.querySelector('#proposal-title')?.textContent?.trim()).toBe(
        'Review the proposed change',
      );
      expect(dialog.querySelector('.note')?.textContent).toBe(
        'Added a review step.',
      );
      // The code, against the diagram as it is.
      const changed = [...dialog.querySelectorAll('.row')]
        .filter((row) => row.getAttribute('data-type') !== 'same')
        .map(
          (row) =>
            `${row.querySelector('.mark')?.textContent}${row.querySelector('.text')?.textContent}`,
        );
      expect(changed).toEqual([
        '−  A[Start] --> B[Done]',
        '+  A[Start] --> R[Review]',
        '+  R --> B[Done]',
      ]);
      // In figures to see, and in words to hear.
      expect(dialog.querySelector('.stats__added')?.textContent).toBe('+2');
      expect(dialog.querySelector('.stats__removed')?.textContent).toBe('−1');
      expect(
        dialog.querySelector('.stats .fg-visually-hidden')?.textContent,
      ).toBe('2 lines added, 1 line removed');
      // The diagram it would make.
      const preview = dialog.querySelector('.preview');
      expect(preview?.getAttribute('role')).toBe('img');
      expect(preview?.querySelector('svg')?.getAttribute('data-label')).toBe(
        BETTER,
      );
      expect(
        dialog.querySelector('.meta')?.textContent?.replace(/\s+/g, ' ').trim(),
      ).toBe(
        'Written by Claude Sonnet 5.5 with your key: 1,204 tokens in, 310 out.',
      );
      // Nothing has been changed by showing it.
      expect(editor.code()).toBe(FLOW);
    });

    it('becomes the diagram when accepted, and the box is free again', async () => {
      await proposed();
      reviewButton('Accept').click();
      await settle();
      expect(editor.code()).toBe(BETTER);
      expect(review()).toBeNull();
      expect(field().value).toBe('');
      expect(button('Ask the assistant').getAttribute('aria-disabled')).toBe(
        'true',
      );
    });

    it('changes nothing when rejected, and keeps the request to work on', async () => {
      await proposed();
      reviewButton('Reject').click();
      await settle();
      expect(editor.code()).toBe(FLOW);
      expect(review()).toBeNull();
      expect(assistant.proposal()).toBeNull();
      expect(field().value).toBe('Add a review step');
    });

    it('is rejected by closing the review', async () => {
      await proposed();
      (
        review()?.querySelector(
          'button[aria-label="Close without changing the diagram"]',
        ) as HTMLButtonElement
      ).click();
      await settle();
      expect(editor.code()).toBe(FLOW);
      expect(assistant.proposal()).toBeNull();
      expect(review()).toBeNull();
    });

    it('is compared with the diagram as it is now, not as it was when asked', async () => {
      await proposed();
      // Somebody adds a line while the review is open.
      editor.edit(`${FLOW}  B --> C[Ship]\n`);
      await settle();
      const removed = [...(review()?.querySelectorAll('.row') ?? [])]
        .filter((row) => row.getAttribute('data-type') === 'removed')
        .map((row) => row.querySelector('.text')?.textContent);
      // Accepting would take their line away: the diff says so.
      expect(removed).toEqual(['  A[Start] --> B[Done]', '  B --> C[Ship]']);
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
    });

    it('says so when the diagram has changed since it was asked for', async () => {
      await proposed();
      const notice = () =>
        [...(review()?.querySelectorAll('.fg-notice--info') ?? [])].map(
          (found) => found.textContent?.replace(/\s+/g, ' ').trim(),
        );
      expect(notice()).toEqual([]);

      editor.edit(`${FLOW}  B --> C[Ship]\n`);
      await settle();
      expect(notice()).toEqual([
        'The diagram has changed since this was asked for. The comparison below is with the diagram as it is now: accepting replaces those newer changes too.',
      ]);
      expect(
        review()?.querySelector('.fg-notice--info')?.getAttribute('role'),
      ).toBe('status');
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
    });

    it('cannot be accepted by somebody who may no longer edit, and says why', async () => {
      await proposed();
      expect(review()?.querySelector('.locked')).toBeNull();
      // A past version is put on show: the diagram is read-only for now.
      editor.preview.set({
        id: 'v1',
        diagramId: 'd1',
        version: 1,
        title: 'Checkout flow',
        code: FLOW,
        reason: 'edit',
        via: 'web',
        authorName: 'Ada',
        authorUserId: 'u1',
        sizeBytes: FLOW.length,
        parts: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        isCurrent: false,
      } as NonNullable<ReturnType<typeof editor.preview>>);
      await settle();
      expect(reviewButton('Accept').disabled).toBe(true);
      expect(review()?.querySelector('.locked')?.textContent).toContain(
        'can no longer be edited here',
      );
      reviewButton('Accept').click();
      await settle();
      expect(editor.code()).toBe(FLOW);
    });

    it('is shown with its error when Mermaid cannot draw it', async () => {
      await opened();
      claude.willAnswer(aDiagramReply('flowchart TD\n  A --> oops\n'));
      await type('Add a review step');
      await press('Enter');
      const dialog = review() as HTMLElement;
      expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
        'Mermaid cannot draw this proposal: Parse error',
      );
      expect(dialog.querySelector('.preview--none')?.textContent).toContain(
        'nothing to preview',
      );
      // It can still be taken, to be mended by hand.
      expect(reviewButton('Accept').disabled).toBe(false);
    });
  });

  it('offers to fix a diagram that has an error', async () => {
    await opened('flowchart TD\n  A --> oops\n');
    const fix = [...element.querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.includes('Fix the error with AI'),
    );
    expect(fix).toBeDefined();
    claude.willAnswer(aDiagramReply(FLOW, 'Fixed the arrow.'));
    claude.hold();
    fix?.focus();
    fix?.click();
    await settle();
    // The button is gone while the answer is on its way; the focus is not.
    expect(element.querySelector('.fix')).toBeNull();
    expect(document.activeElement).toBe(field());
    claude.release();
    await settle();
    expect(claude.asked[0]).toMatchObject({
      prompt: 'Fix the error so that the diagram renders. Change nothing else.',
      error: { line: 2 },
    });
    expect(review()).not.toBeNull();
  });

  it('has no such offer while the diagram is fine', async () => {
    await opened();
    expect(element.querySelector('.fix')).toBeNull();
  });

  it('names the model it will ask, and lets another be chosen', async () => {
    await opened();
    const model = button('Model: Claude Sonnet 5.5');
    expect(model.textContent?.trim()).toBe('Sonnet 5.5');
    model.click();
    await settle();
    const items = [
      ...document.querySelectorAll<HTMLElement>(
        '.cdk-overlay-container [role^="menuitem"]',
      ),
    ];
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'Claude Sonnet 5.5',
      'Claude Opus 5.5',
      'Claude Haiku 5.5',
      'Claude Fable 5.2',
      'AI settings…',
    ]);
    expect(items[0].getAttribute('aria-checked')).toBe('true');
    expect(items.at(-1)?.getAttribute('href')).toBe('/settings/ai');

    items[2].click();
    await settle();
    expect(localStorage.getItem('freagram.ai.model')).toBe('claude-haiku-5-5');
    expect(button('Model: Claude Haiku 5.5').textContent?.trim()).toBe(
      'Haiku 5.5',
    );
  });

  it('lists a model that was typed in by hand among those on offer', async () => {
    localStorage.setItem('freagram.ai.model', 'claude-next-9');
    await opened();
    const model = button('Model: claude-next-9');
    expect(model.textContent?.trim()).toBe('claude-next-9');
    model.click();
    await settle();
    const checked = [
      ...document.querySelectorAll('.cdk-overlay-container [role^="menuitem"]'),
    ].filter((item) => item.getAttribute('aria-checked') === 'true');
    expect(checked.map((item) => item.textContent?.trim())).toEqual([
      'claude-next-9',
    ]);
  });
});
