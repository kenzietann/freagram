import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DiagramDto, UpdateDiagramDto, UserDto } from '@freagram/shared';
import {
  AssistantError,
  DiagramAssistant,
  FIX_PROMPT,
} from '../../../core/ai/assistant';
import {
  FakeAssistant,
  TEST_AI_KEY,
  aDiagramReply,
  aMessageReply,
} from '../../../core/ai/testing';
import { DiagramsApi } from '../../../core/api/diagrams.api';
import { AuthService } from '../../../core/auth/auth.service';
import { MermaidRenderer } from '../../../core/mermaid/mermaid-renderer';
import { EditorStore } from '../editor.store';
import { FakeRenderer, aDiagram } from '../testing';
import { AssistantStore, MAX_ASSISTANT_CODE } from './assistant.store';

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

describe('AssistantStore', () => {
  let server: DiagramDto;
  let updates: UpdateDiagramDto[];
  let renderer: FakeRenderer;
  let claude: FakeAssistant;
  let editor: EditorStore;
  let assistant: AssistantStore;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    localStorage.setItem('freagram.ai.key.u1', TEST_AI_KEY);
    updates = [];
    renderer = new FakeRenderer();
    claude = new FakeAssistant();
    TestBed.configureTestingModule({
      providers: [
        EditorStore,
        AssistantStore,
        {
          provide: DiagramsApi,
          useValue: {
            get: async () => ({ ...server }),
            update: async (_id: string, body: UpdateDiagramDto) => {
              updates.push(body);
              return { ...server, ...body };
            },
          },
        },
        { provide: MermaidRenderer, useValue: renderer },
        { provide: DiagramAssistant, useValue: claude },
        { provide: AuthService, useValue: { user: signal(user) } },
      ],
    });
    editor = TestBed.inject(EditorStore);
    assistant = TestBed.inject(AssistantStore);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    localStorage.clear();
  });

  const settle = () => vi.advanceTimersByTimeAsync(0);

  async function opened(code = FLOW, overrides: Partial<DiagramDto> = {}) {
    server = aDiagram({ code, ...overrides });
    await editor.load('d1');
    await settle();
  }

  it('is there for those who may change the diagram, and for nobody else', async () => {
    await opened(FLOW, { role: 'viewer' });
    expect(assistant.available()).toBe(false);
    claude.willAnswer(aDiagramReply(BETTER));
    await assistant.ask('Add a review step');
    expect(claude.asked).toEqual([]);
    expect(assistant.proposal()).toBeNull();
  });

  it('asks for the key first, and asks nobody anything without one', async () => {
    localStorage.clear();
    await opened();
    await assistant.ask('Add a review step');
    expect(assistant.phase()).toEqual({
      name: 'failed',
      kind: 'no-key',
      message: 'Add your Anthropic API key in Settings to use the assistant.',
    });
    expect(claude.asked).toEqual([]);
  });

  it('sends the request with the diagram as it is, the chosen model and the person’s key', async () => {
    await opened();
    localStorage.setItem('freagram.ai.model', 'claude-opus-5-5');
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    claude.willAnswer(aDiagramReply(BETTER));
    await assistant.ask('  Add a review step  ');
    expect(claude.asked).toEqual([
      {
        prompt: 'Add a review step',
        code: FLOW,
        error: null,
        model: 'claude-opus-5-5',
        key: TEST_AI_KEY,
      },
    ]);
  });

  it('holds what comes back as a proposal, and leaves the diagram alone', async () => {
    await opened();
    claude.willAnswer(
      aDiagramReply(BETTER, 'Added a review step.', {
        inputTokens: 300,
        outputTokens: 40,
      }),
    );
    await assistant.ask('Add a review step');

    expect(assistant.phase()).toEqual({ name: 'idle' });
    const proposal = assistant.proposal();
    expect(proposal).toMatchObject({
      code: BETTER,
      note: 'Added a review step.',
      error: null,
      model: 'claude-sonnet-5-5',
      usage: { inputTokens: 300, outputTokens: 40 },
    });
    // Drawn already, to be looked at.
    expect(proposal?.rendered?.svg.getAttribute('data-label')).toBe(BETTER);
    // Nothing has changed, here or on the server.
    expect(editor.code()).toBe(FLOW);
    expect(editor.saveState()).toBe('saved');
    await vi.advanceTimersByTimeAsync(5000);
    expect(updates).toEqual([]);
  });

  it('says how far it is while it waits', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.progress = [12, 480];
    claude.hold();
    const asking = assistant.ask('Add a review step');
    await settle();
    expect(assistant.working()).toBe(true);
    expect(assistant.phase()).toEqual({
      name: 'working',
      step: 'writing',
      written: 480,
    });
    claude.release();
    await asking;
    expect(assistant.working()).toBe(false);
  });

  it('takes one request at a time', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.hold();
    const first = assistant.ask('Add a review step');
    await settle();
    await assistant.ask('And another thing');
    expect(claude.asked).toHaveLength(1);
    claude.release();
    await first;
  });

  it('makes the proposal the diagram when it is accepted, to be saved like any edit', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    await assistant.ask('Add a review step');
    const rendersBefore = renderer.calls.length;

    assistant.accept();
    expect(editor.code()).toBe(BETTER);
    expect(assistant.proposal()).toBeNull();
    expect(assistant.accepted()).toBe(1);
    // Drawn at once, not after the pause that typing gets.
    expect(renderer.calls.length).toBe(rendersBefore + 1);
    expect(editor.saveState()).toBe('unsaved');
    await vi.advanceTimersByTimeAsync(5000);
    expect(updates.map((update) => update.code)).toEqual([BETTER]);
  });

  it('changes nothing when the proposal is rejected', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    await assistant.ask('Add a review step');
    assistant.reject();
    expect(assistant.proposal()).toBeNull();
    expect(editor.code()).toBe(FLOW);
    expect(assistant.accepted()).toBe(0);
    // Accepting what is no longer there does nothing either.
    assistant.accept();
    expect(editor.code()).toBe(FLOW);
  });

  it('passes on what the assistant says when it has a question instead of a diagram', async () => {
    await opened();
    claude.willAnswer(aMessageReply('Between which two steps?'));
    await assistant.ask('Add a review step');
    expect(assistant.phase()).toEqual({
      name: 'said',
      text: 'Between which two steps?',
    });
    expect(assistant.proposal()).toBeNull();
    assistant.dismiss();
    expect(assistant.phase()).toEqual({ name: 'idle' });
  });

  it('says so when the answer changes nothing', async () => {
    await opened();
    claude.willAnswer(
      aDiagramReply(
        'flowchart TD\n  A[Start] --> B[Done]',
        'It already has that.',
      ),
    );
    await assistant.ask('Make sure it starts at Start');
    expect(assistant.proposal()).toBeNull();
    expect(assistant.phase()).toEqual({
      name: 'said',
      text: 'It already has that. (That leaves the diagram as it is.)',
    });
  });

  describe('an answer that is not valid Mermaid', () => {
    const BROKEN = 'flowchart TD\n  A --> oops\n';

    it('goes back to the assistant once, with what Mermaid said, before anybody sees it', async () => {
      await opened();
      claude.willAnswer(
        aDiagramReply(BROKEN, 'Added a review step.', {
          inputTokens: 300,
          outputTokens: 40,
        }),
        aDiagramReply(BETTER, 'Fixed the arrow.', {
          inputTokens: 350,
          outputTokens: 45,
        }),
      );
      await assistant.ask('Add a review step');

      expect(claude.asked).toHaveLength(2);
      expect(claude.asked[1]).toMatchObject({
        prompt: FIX_PROMPT,
        code: BROKEN,
        error: { message: 'Parse error\nExpecting NEWLINE', line: 2 },
        model: 'claude-sonnet-5-5',
      });
      expect(assistant.proposal()).toMatchObject({
        code: BETTER,
        // What it set out to do, not what it had to mend.
        note: 'Added a review step.',
        error: null,
        usage: { inputTokens: 650, outputTokens: 85 },
      });
    });

    it('is shown with its error when the second try is no better', async () => {
      await opened();
      claude.willAnswer(
        aDiagramReply(BROKEN),
        aDiagramReply(`${BROKEN}  B --> C\n`),
      );
      await assistant.ask('Add a review step');
      expect(claude.asked).toHaveLength(2);
      const proposal = assistant.proposal();
      expect(proposal?.code).toBe(`${BROKEN}  B --> C\n`);
      expect(proposal?.rendered).toBeNull();
      expect(proposal?.error?.message).toBe('Parse error');
    });

    it('is shown as it is when the second try comes to nothing: it was paid for', async () => {
      await opened();
      claude.willAnswer(
        aDiagramReply(BROKEN, 'Added a review step.', {
          inputTokens: 300,
          outputTokens: 40,
        }),
        new AssistantError(
          'busy',
          'Anthropic is having trouble at the moment.',
        ),
      );
      await assistant.ask('Add a review step');
      expect(claude.asked).toHaveLength(2);
      expect(assistant.phase()).toEqual({ name: 'idle' });
      expect(assistant.proposal()).toMatchObject({
        code: BROKEN,
        note: 'Added a review step.',
        rendered: null,
        usage: { inputTokens: 300, outputTokens: 40 },
      });
      expect(assistant.proposal()?.error?.message).toBe('Parse error');
    });

    it('stands as it is when the assistant answers the second time in words', async () => {
      await opened();
      claude.willAnswer(
        aDiagramReply(BROKEN),
        aMessageReply('I cannot fix that.'),
      );
      await assistant.ask('Add a review step');
      expect(assistant.proposal()).toMatchObject({ code: BROKEN });
      expect(assistant.proposal()?.error).not.toBeNull();
    });
  });

  it('asks for the error in the diagram to be fixed, saying what Mermaid reported', async () => {
    await opened('flowchart TD\n  A --> oops\n');
    expect(editor.renderError()).not.toBeNull();
    claude.willAnswer(aDiagramReply(FLOW, 'Fixed the arrow.'));
    await assistant.fix();
    expect(claude.asked).toEqual([
      {
        prompt: FIX_PROMPT,
        code: 'flowchart TD\n  A --> oops\n',
        error: { message: 'Parse error\nExpecting NEWLINE', line: 2 },
        model: 'claude-sonnet-5-5',
        key: TEST_AI_KEY,
      },
    ]);
    expect(assistant.proposal()?.code).toBe(FLOW);
  });

  it('says what went wrong when no answer comes', async () => {
    await opened();
    claude.willAnswer(
      new AssistantError('key', 'Anthropic did not accept this API key.'),
    );
    await assistant.ask('Add a review step');
    expect(assistant.phase()).toEqual({
      name: 'failed',
      kind: 'key',
      message: 'Anthropic did not accept this API key.',
    });
    expect(assistant.proposal()).toBeNull();
    assistant.dismiss();
    expect(assistant.phase()).toEqual({ name: 'idle' });
  });

  it('stops when told to, and takes no notice of an answer that comes after', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.hold();
    const asking = assistant.ask('Add a review step');
    await settle();

    assistant.stop();
    expect(claude.signal?.aborted).toBe(true);
    expect(assistant.phase()).toEqual({ name: 'idle' });

    claude.release();
    await asking;
    expect(assistant.proposal()).toBeNull();
    expect(assistant.phase()).toEqual({ name: 'idle' });
  });

  it('remembers what the assistant was shown, to tell a later change by', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    await assistant.ask('Add a review step');
    expect(assistant.proposal()?.base).toBe(FLOW);
  });

  it('never offers an answer to another diagram than the one it was asked about', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.hold();
    const asking = assistant.ask('Add a review step');
    await settle();
    const signal = claude.signal;

    // The page turns to another diagram while the answer is on its way.
    server = aDiagram({ id: 'd2', code: 'pie\n  "A": 1\n' });
    await editor.load('d2');
    await settle();
    TestBed.tick();
    expect(signal?.aborted).toBe(true);
    expect(assistant.phase()).toEqual({ name: 'idle' });

    claude.release();
    await asking;
    TestBed.tick();
    expect(assistant.proposal()).toBeNull();
    expect(editor.code()).toBe('pie\n  "A": 1\n');
  });

  it('puts a proposal away when the page turns to another diagram', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    await assistant.ask('Add a review step');
    expect(assistant.proposal()).not.toBeNull();

    server = aDiagram({ id: 'd2', code: 'pie\n  "A": 1\n' });
    await editor.load('d2');
    await settle();
    TestBed.tick();
    expect(assistant.proposal()).toBeNull();
    assistant.accept();
    expect(editor.code()).toBe('pie\n  "A": 1\n');
  });

  it('stops asking when the editor is closed', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.hold();
    const asking = assistant.ask('Add a review step');
    await settle();
    const signal = claude.signal;

    TestBed.resetTestingModule();
    expect(signal?.aborted).toBe(true);
    claude.release();
    await asking;
  });

  it('puts the answer aside when the person may no longer edit by the time it comes', async () => {
    await opened();
    claude.willAnswer(aDiagramReply(BETTER));
    claude.hold();
    const asking = assistant.ask('Add a review step');
    await settle();
    // A past version is put on show meanwhile: read-only for now.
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
    claude.release();
    await asking;
    expect(assistant.proposal()).toBeNull();
    expect(assistant.phase()).toMatchObject({
      name: 'failed',
      message:
        'This diagram can no longer be edited here, so the answer was put aside.',
    });
  });

  it('does not send a diagram that is too large to be written out again', async () => {
    const big = `flowchart TD\n${'  A --> B\n'.repeat(MAX_ASSISTANT_CODE / 10 + 1)}`;
    await opened(big);
    await assistant.ask('Tidy it up');
    expect(claude.asked).toEqual([]);
    expect(assistant.phase()).toMatchObject({
      name: 'failed',
      kind: 'too-large',
    });
  });

  it('writes the proposal with the line endings the diagram has', async () => {
    await opened('flowchart TD\r\n  A[Start] --> B[Done]\r\n');
    claude.willAnswer(aDiagramReply(BETTER));
    await assistant.ask('Add a review step');
    expect(assistant.proposal()?.code).toBe(
      'flowchart TD\r\n  A[Start] --> R[Review]\r\n  R --> B[Done]\r\n',
    );
  });

  it('asks nothing when nothing is asked', async () => {
    await opened();
    await assistant.ask('   ');
    expect(claude.asked).toEqual([]);
    expect(assistant.phase()).toEqual({ name: 'idle' });
  });
});
