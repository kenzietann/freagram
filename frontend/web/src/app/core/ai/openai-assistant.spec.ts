import { aiProvider } from './ai-providers';
import { AssistantError, SYSTEM_PROMPT } from './assistant';
import { OpenAiAssistant } from './openai-assistant';

const REQUEST = {
  prompt: 'A login flow',
  code: '',
  error: null,
  model: 'gpt-6.2-sol',
};

/** A streamed answer, the way the OpenAI chat API sends it. */
function stream(chunks: unknown[], finish = 'stop'): Response {
  const lines = [
    ...chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`),
    `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }], usage: { prompt_tokens: 120, completion_tokens: 40 } })}\n\n`,
    'data: [DONE]\n\n',
  ].join('');
  // Cut into odd pieces: a chunk may arrive split anywhere.
  const bytes = new TextEncoder().encode(lines);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let at = 0; at < bytes.length; at += 7) {
          controller.enqueue(bytes.slice(at, at + 7));
        }
        controller.close();
      },
    }),
    { status: 200 },
  );
}

const text = (content: string) => ({ choices: [{ delta: { content } }] });

describe('OpenAiAssistant', () => {
  function assistant(answer: (url: string, init: RequestInit) => Response) {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return answer(url, init);
    }) as unknown as typeof fetch;
    return {
      calls,
      assistant: new OpenAiAssistant(aiProvider('openai'), fake),
    };
  }

  it('asks the provider, with the key, and reads the streamed diagram', async () => {
    const { calls, assistant: ai } = assistant(() =>
      stream([
        text('Drew a login flow.\n\n```mer'),
        text('maid\nflowchart TD\n  A --> B\n```'),
      ]),
    );
    const progress: number[] = [];
    const reply = await ai.ask(REQUEST, {
      key: 'sk-test-123',
      onProgress: (n) => progress.push(n),
    });

    expect(reply).toEqual({
      kind: 'diagram',
      code: 'flowchart TD\n  A --> B\n',
      note: 'Drew a login flow.',
      usage: { inputTokens: 120, outputTokens: 40 },
    });
    expect(progress.length).toBeGreaterThan(0);
    expect(calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
    expect(calls[0].init.credentials).toBe('omit');
    expect(
      (calls[0].init.headers as Record<string, string>)['Authorization'],
    ).toBe('Bearer sk-test-123');
    const body = JSON.parse(calls[0].init.body as string);
    expect(body).toMatchObject({ model: 'gpt-6.2-sol', stream: true });
    expect(body.messages[0]).toEqual({
      role: 'system',
      content: SYSTEM_PROMPT,
    });
  });

  it('says what went wrong, naming the provider', async () => {
    const answers: Record<number, string> = {
      401: 'key',
      402: 'billing',
      404: 'model',
      429: 'busy',
      503: 'busy',
    };
    for (const [status, kind] of Object.entries(answers)) {
      const { assistant: ai } = assistant(
        () => new Response('{"error":{"message":"nope"}}', { status: +status }),
      );
      const failure = await ai.ask(REQUEST, { key: 'k' }).catch((e) => e);
      expect(failure).toBeInstanceOf(AssistantError);
      expect(failure.kind).toBe(kind);
      expect(failure.params?.provider).toBe('OpenAI');
    }
  });

  it('sends a picture before the request, as a data URL', async () => {
    const { calls, assistant: ai } = assistant(() =>
      stream([text('```mermaid\nflowchart TD\n  A --> B\n```')]),
    );
    await ai.ask(
      { ...REQUEST, image: { mediaType: 'image/jpeg', data: 'AAAA' } },
      { key: 'k' },
    );
    const body = JSON.parse(calls[0].init.body as string);
    expect(body.messages[1].content).toEqual([
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } },
      { type: 'text', text: '<request>\nA login flow\n</request>' },
    ]);
  });

  it('says when the model cannot read pictures', async () => {
    const { assistant: ai } = assistant(
      () =>
        new Response(
          '{"error":{"message":"Invalid content type. image_url is only supported by certain models."}}',
          { status: 400 },
        ),
    );
    const withPicture = ai.ask(
      { ...REQUEST, image: { mediaType: 'image/jpeg', data: 'AAAA' } },
      { key: 'k' },
    );
    await expect(withPicture).rejects.toMatchObject({
      kind: 'model',
      message: expect.stringContaining('cannot read pictures'),
    });
  });

  it('knows a wrong key when a provider answers it with 400', async () => {
    const { assistant: ai } = assistant(
      () =>
        new Response(
          '{"code":"invalid-argument","error":"Incorrect API key provided."}',
          { status: 400 },
        ),
    );
    await expect(ai.models('k')).rejects.toMatchObject({ kind: 'key' });
  });

  it('checks an OpenRouter key where it can be checked', async () => {
    const calls: string[] = [];
    const ai = new OpenAiAssistant(aiProvider('openrouter'), (async (
      url: string,
    ) => {
      calls.push(url);
      return url.endsWith('/key')
        ? new Response('{"error":{"message":"Invalid API key"}}', {
            status: 401,
          })
        : new Response('{"data":[{"id":"openrouter/auto"}]}');
    }) as unknown as typeof fetch);
    await expect(ai.check('k', 'openrouter/auto')).rejects.toMatchObject({
      kind: 'key',
    });
    expect(calls).toEqual(['https://openrouter.ai/api/v1/key']);
  });

  it('reports a cut-off diagram, and a network failure', async () => {
    const cut = assistant(() =>
      stream([text('```mermaid\nflowchart TD\n  A -->')], 'length'),
    );
    await expect(
      cut.assistant.ask(REQUEST, { key: 'k' }),
    ).rejects.toMatchObject({
      kind: 'cut-off',
    });

    const offline = new OpenAiAssistant(aiProvider('mistral'), (() =>
      Promise.reject(
        new TypeError('Failed to fetch'),
      )) as unknown as typeof fetch);
    await expect(offline.ask(REQUEST, { key: 'k' })).rejects.toMatchObject({
      kind: 'network',
      params: { provider: 'Mistral' },
    });
  });

  it('lists the models a key can use, and checks one', async () => {
    const { calls, assistant: ai } = assistant(
      () =>
        new Response(
          JSON.stringify({
            data: [{ id: 'models/gemini-3.8-flash' }, { id: 'a-model' }],
          }),
        ),
    );
    expect(await ai.models('k')).toEqual(['a-model', 'gemini-3.8-flash']);
    expect(calls[0].url).toBe('https://api.openai.com/v1/models');
    expect(await ai.check('k', 'a-model')).toBe('a-model');
    await expect(ai.check('k', 'missing')).rejects.toMatchObject({
      kind: 'model',
    });
  });
});
