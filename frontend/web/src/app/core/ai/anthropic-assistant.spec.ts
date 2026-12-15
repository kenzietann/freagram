import { AnthropicAssistant } from './anthropic-assistant';
import {
  AssistantError,
  type AssistantRequest,
  SYSTEM_PROMPT,
} from './assistant';

const KEY = 'sk-ant-api03-test-key-not-a-real-one-0000000000AAAA';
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

interface Sent {
  url: string;
  method: string;
  headers: Headers;
  body: Record<string, unknown> | null;
}

/** An answer as Anthropic streams it: server-sent events. */
function streamed(
  text: string,
  options: {
    stop?: string;
    details?: unknown;
    thinking?: boolean;
    pieces?: number;
  } = {},
): Response {
  const events: Array<Record<string, unknown>> = [
    {
      type: 'message_start',
      message: {
        id: 'msg_test',
        type: 'message',
        role: 'assistant',
        model: 'claude-sonnet-5-5',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 321, output_tokens: 1 },
      },
    },
  ];
  let index = 0;
  if (options.thinking) {
    events.push(
      {
        type: 'content_block_start',
        index,
        content_block: { type: 'thinking', thinking: '', signature: '' },
      },
      {
        type: 'content_block_delta',
        index,
        delta: { type: 'signature_delta', signature: 'sig' },
      },
      { type: 'content_block_stop', index },
    );
    index++;
  }
  if (text !== '') {
    const size = Math.ceil(text.length / (options.pieces ?? 3));
    events.push({
      type: 'content_block_start',
      index,
      content_block: { type: 'text', text: '' },
    });
    for (let at = 0; at < text.length; at += size) {
      events.push({
        type: 'content_block_delta',
        index,
        delta: { type: 'text_delta', text: text.slice(at, at + size) },
      });
    }
    events.push({ type: 'content_block_stop', index });
  }
  events.push(
    {
      type: 'message_delta',
      delta: {
        stop_reason: options.stop ?? 'end_turn',
        stop_sequence: null,
        ...(options.details ? { stop_details: options.details } : {}),
      },
      usage: { output_tokens: 87 },
    },
    { type: 'message_stop' },
  );
  return new Response(
    events
      .map(
        (event) =>
          `event: ${String(event['type'])}\ndata: ${JSON.stringify(event)}\n\n`,
      )
      .join(''),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  );
}

/** An error as Anthropic reports one. (Marked as not worth retrying.) */
function refusedWith(status: number, type: string, message: string): Response {
  return new Response(
    JSON.stringify({ type: 'error', error: { type, message } }),
    {
      status,
      headers: {
        'content-type': 'application/json',
        'x-should-retry': 'false',
      },
    },
  );
}

describe('AnthropicAssistant', () => {
  let sent: Sent[];
  let answer: (sent: Sent, init: RequestInit) => Promise<Response> | Response;
  let assistant: AnthropicAssistant;

  beforeEach(() => {
    sent = [];
    answer = () =>
      streamed('Added it.\n\n```mermaid\nflowchart TD\n  A --> B\n```');
    const network = (async (
      input: RequestInfo | URL,
      init: RequestInit = {},
    ) => {
      const body = typeof init.body === 'string' ? init.body : null;
      const request: Sent = {
        url: String(input instanceof Request ? input.url : input),
        method: init.method ?? 'GET',
        headers: new Headers(init.headers),
        body: body ? (JSON.parse(body) as Record<string, unknown>) : null,
      };
      sent.push(request);
      return answer(request, init);
    }) as typeof fetch;
    assistant = new AnthropicAssistant(network);
  });

  const failure = async (
    promise: Promise<unknown>,
  ): Promise<AssistantError> => {
    try {
      await promise;
    } catch (error) {
      if (error instanceof AssistantError) return error;
      throw error;
    }
    throw new Error('expected the assistant to fail');
  };

  it('asks Anthropic directly, with the person’s own key', async () => {
    await assistant.ask(request(), { key: KEY });
    expect(sent).toHaveLength(1);
    const [call] = sent;
    expect(call.url).toBe('https://api.anthropic.com/v1/messages');
    expect(call.method.toUpperCase()).toBe('POST');
    // (The SDK sends an API key as a bearer token.)
    expect(call.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(call.headers.get('x-api-key')).toBeNull();
    // What tells Anthropic that this is a page calling with a user's key.
    expect(call.headers.get('anthropic-dangerous-direct-browser-access')).toBe(
      'true',
    );
    expect(call.headers.get('anthropic-version')).toBeTruthy();
  });

  it('sends the model, the instructions, the diagram and the request, as a stream', async () => {
    await assistant.ask(request(), { key: KEY });
    const body = sent[0].body ?? {};
    expect(body['model']).toBe('claude-sonnet-5-5');
    expect(body['stream']).toBe(true);
    expect(body['max_tokens']).toBe(32_000);
    expect(body['system']).toBe(SYSTEM_PROMPT);
    expect(body['messages']).toEqual([
      {
        role: 'user',
        content:
          '<current_diagram>\nflowchart TD\n  A[Start] --> B[Done]\n</current_diagram>\n\n<request>\nAdd a review step\n</request>',
      },
    ]);
    expect(body['output_config']).toEqual({ effort: 'medium' });
    // Nothing the current models reject.
    for (const gone of ['temperature', 'top_p', 'top_k', 'thinking', 'tools']) {
      expect(body).not.toHaveProperty(gone);
    }
  });

  it('sends a picture before the request', async () => {
    await assistant.ask(
      request({ code: '', image: { mediaType: 'image/jpeg', data: 'AAAA' } }),
      { key: KEY },
    );
    expect(sent[0].body?.['messages']).toEqual([
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' },
          },
          { type: 'text', text: '<request>\nAdd a review step\n</request>' },
        ],
      },
    ]);
  });

  it('sends a model it does not know no setting that model may not know', async () => {
    await assistant.ask(request({ model: 'claude-next-9' }), { key: KEY });
    expect(sent[0].body?.['model']).toBe('claude-next-9');
    expect(sent[0].body).not.toHaveProperty('output_config');
  });

  it('returns the diagram, what was said about it, and what it cost', async () => {
    const reply = await assistant.ask(request(), { key: KEY });
    expect(reply).toEqual({
      kind: 'diagram',
      code: 'flowchart TD\n  A --> B\n',
      note: 'Added it.',
      usage: { inputTokens: 321, outputTokens: 87 },
    });
  });

  it('reads past the thinking that comes before the answer', async () => {
    answer = () =>
      streamed('```mermaid\npie\n  "A": 1\n```', { thinking: true });
    const reply = await assistant.ask(request(), { key: KEY });
    expect(reply).toMatchObject({ kind: 'diagram', code: 'pie\n  "A": 1\n' });
  });

  it('says how much has been written while it is being written', async () => {
    const text = 'Done.\n\n```mermaid\nflowchart TD\n  A --> B\n```';
    answer = () => streamed(text, { pieces: 4 });
    const progress: number[] = [];
    await assistant.ask(request(), {
      key: KEY,
      onProgress: (characters) => progress.push(characters),
    });
    expect(progress.length).toBeGreaterThan(1);
    expect(progress.at(-1)).toBe(text.length);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress);
  });

  it('passes on what Claude says when it draws nothing', async () => {
    answer = () => streamed('Which steps should the review go between?');
    expect(await assistant.ask(request(), { key: KEY })).toMatchObject({
      kind: 'message',
      text: 'Which steps should the review go between?',
    });
  });

  it.each([
    [
      401,
      'authentication_error',
      'invalid x-api-key',
      'key',
      /did not accept this API key/,
    ],
    [
      402,
      'billing_error',
      'credit balance too low',
      'billing',
      /billing problem/,
    ],
    [
      403,
      'permission_error',
      'Workspace not allowed',
      'permission',
      /Workspace not allowed/,
    ],
    [
      404,
      'not_found_error',
      'model: claude-sonnet-5-5',
      'model',
      /“claude-sonnet-5-5” is not available/,
    ],
    [413, 'request_too_large', 'too large', 'too-large', /too large/],
    [429, 'rate_limit_error', 'slow down', 'busy', /rate or spending limit/],
    [529, 'overloaded_error', 'Overloaded', 'busy', /having trouble/],
    [
      400,
      'invalid_request_error',
      'prompt is too long',
      'other',
      /prompt is too long/,
    ],
  ])(
    'explains a %i from Anthropic (%s)',
    async (status, type, message, kind, words) => {
      answer = () => refusedWith(status, type, message);
      const error = await failure(assistant.ask(request(), { key: KEY }));
      expect(error.kind).toBe(kind);
      expect(error.message).toMatch(words);
      // Whatever is shown, the key is not in it.
      expect(error.message).not.toContain(KEY);
      expect(sent).toHaveLength(1);
    },
  );

  it('says so when Anthropic cannot be reached', async () => {
    answer = () => {
      throw new TypeError('Failed to fetch');
    };
    vi.useFakeTimers();
    const outcome = failure(assistant.ask(request(), { key: KEY }));
    // (The SDK tries again a couple of times before it gives up.)
    await vi.runAllTimersAsync();
    const error = await outcome;
    vi.useRealTimers();
    expect(error.kind).toBe('network');
    expect(error.message).toMatch(/Could not reach Anthropic/);
    expect(sent.length).toBeGreaterThan(1);
  });

  it('sends the key to Anthropic whatever the environment says', async () => {
    // Where there is an environment (not in a browser), it has no say.
    vi.stubEnv('ANTHROPIC_BASE_URL', 'https://elsewhere.example');
    vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'some-other-credential');
    await assistant.ask(request(), { key: KEY });
    vi.unstubAllEnvs();
    expect(sent[0].url).toBe('https://api.anthropic.com/v1/messages');
    expect(sent[0].headers.get('authorization')).toBe(`Bearer ${KEY}`);
  });

  it('stops when told to', async () => {
    const control = new AbortController();
    answer = (_sent, init) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        );
      });
    const outcome = failure(
      assistant.ask(request(), { key: KEY, signal: control.signal }),
    );
    await Promise.resolve();
    control.abort();
    const error = await outcome;
    expect(error.kind).toBe('stopped');
  });

  it('says so when Claude declines', async () => {
    answer = () =>
      streamed('', {
        stop: 'refusal',
        details: {
          type: 'refusal',
          category: null,
          explanation: 'This is outside what I can help with.',
        },
      });
    const error = await failure(assistant.ask(request(), { key: KEY }));
    expect(error.kind).toBe('refused');
    expect(error.message).toMatch(/^Claude declined this request/);
  });

  it('says so when the answer ran out before the diagram was finished', async () => {
    answer = () =>
      streamed('Here.\n```mermaid\nflowchart TD\n  A --> ', {
        stop: 'max_tokens',
      });
    const error = await failure(assistant.ask(request(), { key: KEY }));
    expect(error.kind).toBe('cut-off');

    // A finished diagram is a diagram, wherever the answer stopped after it.
    answer = () =>
      streamed('```mermaid\npie\n  "A": 1\n```\nAnd as for the', {
        stop: 'max_tokens',
      });
    expect(await assistant.ask(request(), { key: KEY })).toMatchObject({
      kind: 'diagram',
    });
  });

  it('says so when nothing came back', async () => {
    answer = () => streamed('');
    const error = await failure(assistant.ask(request(), { key: KEY }));
    expect(error.kind).toBe('other');
    expect(error.message).toMatch(/no answer/);
  });

  describe('checking a key', () => {
    it('asks for the model by name, which costs nothing', async () => {
      answer = () =>
        new Response(
          JSON.stringify({
            id: 'claude-opus-5-5',
            type: 'model',
            display_name: 'Claude Opus 5.5',
            created_at: '2026-01-01T00:00:00Z',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      expect(await assistant.check(KEY, 'claude-opus-5-5')).toBe(
        'Claude Opus 5.5',
      );
      expect(sent[0].url).toBe(
        'https://api.anthropic.com/v1/models/claude-opus-5-5',
      );
      expect(sent[0].method.toUpperCase()).toBe('GET');
      expect(sent[0].headers.get('authorization')).toBe(`Bearer ${KEY}`);
      expect(sent[0].body).toBeNull();
    });

    it('explains a key that does not work, and a model it may not use', async () => {
      answer = () =>
        refusedWith(401, 'authentication_error', 'invalid x-api-key');
      expect(
        (await failure(assistant.check(KEY, 'claude-opus-5-5'))).kind,
      ).toBe('key');
      answer = () => refusedWith(404, 'not_found_error', 'model: nope');
      const error = await failure(assistant.check(KEY, 'nope'));
      expect(error.kind).toBe('model');
      expect(error.message).toContain('“nope”');
    });
  });
});
