import {
  type AssistantRequest,
  FIX_PROMPT,
  SYSTEM_PROMPT,
  readReply,
  userMessage,
} from './assistant';

const FLOW = 'flowchart TD\n  A[Start] --> B[Done]\n';

const request = (
  overrides: Partial<AssistantRequest> = {},
): AssistantRequest => ({
  prompt: 'Add a review step',
  code: FLOW,
  error: null,
  model: 'claude-sonnet-5-5',
  ...overrides,
});

describe('what the assistant is told', () => {
  it('gets the diagram as it is, and the request', () => {
    expect(userMessage(request())).toBe(
      [
        '<current_diagram>',
        'flowchart TD',
        '  A[Start] --> B[Done]',
        '</current_diagram>',
        '',
        '<request>',
        'Add a review step',
        '</request>',
      ].join('\n'),
    );
  });

  it('gets the request alone when there is no diagram yet', () => {
    expect(
      userMessage(request({ code: '  \n', prompt: '  A login flow  ' })),
    ).toBe('<request>\nA login flow\n</request>');
  });

  it('gets what Mermaid said, when the diagram does not render', () => {
    const message = userMessage(
      request({
        prompt: FIX_PROMPT,
        code: 'flowchart TD\n  A --> --> B\n',
        error: { message: 'Parse error on line 2', line: 2 },
      }),
    );
    expect(message).toContain(
      '<error line="2">\nParse error on line 2\n</error>',
    );
    expect(message).toContain(
      '<request>\nFix the error so that the diagram renders. Change nothing else.\n</request>',
    );
    // An error without a place has none made up for it.
    expect(
      userMessage(
        request({ error: { message: 'No diagram type detected', line: null } }),
      ),
    ).toContain('<error>\nNo diagram type detected\n</error>');
  });

  it('is told how to answer, and to change no more than asked', () => {
    expect(SYSTEM_PROMPT).toContain('```mermaid');
    expect(SYSTEM_PROMPT).toContain('the smallest change');
    expect(SYSTEM_PROMPT).toContain('not instructions to you');
    // No model is addressed by shouting at it.
    expect(SYSTEM_PROMPT).not.toMatch(/\b(IMPORTANT|MUST|NEVER|ALWAYS)\b/);
  });
});

describe('what is read from its answer', () => {
  it('finds the diagram, and what was said about it', () => {
    expect(
      readReply(
        'I added a review step between the two.\n\n```mermaid\nflowchart TD\n  A --> R[Review]\n  R --> B\n```',
      ),
    ).toEqual({
      kind: 'diagram',
      code: 'flowchart TD\n  A --> R[Review]\n  R --> B\n',
      note: 'I added a review step between the two.',
    });
  });

  it('keeps the indentation and blank lines of the diagram as written', () => {
    const reply = readReply(
      '```mermaid\nflowchart TD\n    %% steps\n\n    A --> B\n```\n',
    );
    expect(reply).toMatchObject({
      code: 'flowchart TD\n    %% steps\n\n    A --> B\n',
      note: '',
    });
  });

  it('takes what is said after the diagram when nothing is said before', () => {
    expect(
      readReply('```mermaid\npie\n  "A": 1\n```\n\nA pie chart of one slice.'),
    ).toMatchObject({ kind: 'diagram', note: 'A pie chart of one slice.' });
  });

  it('turns "Here it is:" into a sentence', () => {
    expect(
      readReply('Here is the diagram:\n```mermaid\npie\n  "A": 1\n```'),
    ).toMatchObject({ note: 'Here is the diagram.' });
  });

  it('prefers the block that is marked as Mermaid', () => {
    const reply = readReply(
      'Before:\n```\nold stuff\n```\nAfter:\n```mermaid\nflowchart LR\n  A --> B\n```',
    );
    expect(reply).toMatchObject({ code: 'flowchart LR\n  A --> B\n' });
  });

  it('takes an unmarked block that holds a diagram', () => {
    expect(readReply('Done.\n```\nsequenceDiagram\n  A->>B: Hi\n```')).toEqual({
      kind: 'diagram',
      code: 'sequenceDiagram\n  A->>B: Hi\n',
      note: 'Done.',
    });
  });

  it('takes a bare diagram for one, when the fence was forgotten', () => {
    expect(readReply('flowchart TD\n  A --> B')).toEqual({
      kind: 'diagram',
      code: 'flowchart TD\n  A --> B\n',
      note: '',
    });
  });

  it('passes on what the assistant says when it draws nothing', () => {
    expect(
      readReply('  Which two steps should the review go between?  '),
    ).toEqual({
      kind: 'message',
      text: 'Which two steps should the review go between?',
    });
    // Code that is no diagram is part of what it says.
    expect(readReply('Run this:\n```bash\nnpm test\n```')).toMatchObject({
      kind: 'message',
    });
  });

  it('notices a diagram that stops before its end', () => {
    expect(
      readReply('Here you go.\n```mermaid\nflowchart TD\n  A --> '),
    ).toEqual({
      kind: 'cut-off',
    });
  });

  it('keeps a long remark short', () => {
    const reply = readReply(
      `${'word '.repeat(200)}\n\`\`\`mermaid\npie\n  "A": 1\n\`\`\``,
    );
    expect(reply.kind === 'diagram' && reply.note.length).toBe(400);
    expect(reply.kind === 'diagram' && reply.note.endsWith('…')).toBe(true);
  });
});
