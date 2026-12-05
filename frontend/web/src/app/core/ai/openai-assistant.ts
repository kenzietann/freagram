import { msg } from '../i18n/i18n.service';
import type { AiProvider } from './ai-providers';
import {
  type AskOptions,
  AssistantError,
  type AssistantReply,
  type AssistantRequest,
  DiagramAssistant,
  SYSTEM_PROMPT,
  readReply,
  userMessage,
} from './assistant';

interface StreamChunk {
  choices?: Array<{
    delta?: { content?: string | null };
    finish_reason?: string | null;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  error?: { message?: string };
}

/**
 * Asks a provider that speaks the OpenAI chat API (OpenAI itself, Google
 * Gemini, xAI, Mistral, DeepSeek, Groq, OpenRouter), from the browser,
 * with the person's own key. Plain `fetch` and a streamed answer: no SDK.
 *
 * The key is sent to `provider.baseUrl` and nowhere else; the page's CSP
 * allows no other host.
 */
export class OpenAiAssistant extends DiagramAssistant {
  /** `fetchWith` replaces the network in tests. */
  constructor(
    private readonly provider: AiProvider,
    private readonly fetchWith: typeof fetch = (...args) => fetch(...args),
  ) {
    super();
  }

  private get name(): string {
    return this.provider.name;
  }

  private async request(
    path: string,
    key: string,
    init: RequestInit = {},
    model = '',
    withImage = false,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchWith(`${this.provider.baseUrl}${path}`, {
        ...init,
        // No cookies, no referrer: only the key goes, and only here.
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: {
          Authorization: `Bearer ${key}`,
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        },
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new AssistantError('stopped', 'Stopped.');
      }
      throw new AssistantError(
        'network',
        msg(
          'Could not reach {provider}. Check your connection; a browser extension or a company network may be blocking it.',
        ),
        { provider: this.name },
      );
    }
    if (!response.ok) throw await this.explain(response, model, withImage);
    return response;
  }

  /** Says what went wrong in words that can be shown to the person. */
  private async explain(
    response: Response,
    model: string,
    withImage = false,
  ): Promise<AssistantError> {
    let said = '';
    try {
      // `{error: {message}}` mostly; `{error: "…"}` (xAI), `{detail}`
      // (Mistral), or a list of such (Google).
      const body = (await response.json()) as unknown;
      const first = (Array.isArray(body) ? body[0] : body) as {
        error?: { message?: string } | string;
        message?: string;
        detail?: string;
      } | null;
      said =
        (typeof first?.error === 'string'
          ? first.error
          : first?.error?.message) ??
        first?.message ??
        (typeof first?.detail === 'string' ? first.detail : '') ??
        '';
    } catch {
      // No readable body.
    }
    // A model that reads text only, sent a picture: mostly a 400 or 422
    // about images (OpenAI "image_url is only supported by certain models",
    // Groq "content must be a string", DeepSeek "unknown variant image_url").
    if (
      withImage &&
      (response.status === 400 || response.status === 422) &&
      /image|vision|multimodal|content must be a string|variant/i.test(said)
    ) {
      return new AssistantError(
        'model',
        msg(
          'The model “{model}” cannot read pictures. In Settings, choose a model from {provider} that can.',
        ),
        { provider: this.name, model },
      );
    }
    // (Google and xAI answer a wrong key with 400.)
    const badKey =
      response.status === 401 ||
      (response.status === 400 && /api[ _-]?key/i.test(said));
    switch (badKey ? 401 : response.status) {
      case 401:
        return new AssistantError(
          'key',
          msg(
            '{provider} did not accept this API key. Check that it is complete and still active.',
          ),
          { provider: this.name, model },
        );
      case 402:
        return new AssistantError(
          'billing',
          msg(
            '{provider} reports a billing problem for this key. Check the plan and the credit of its account.',
          ),
          { provider: this.name, model },
        );
      case 403:
        return new AssistantError(
          'permission',
          msg('{provider} does not allow this with your key. {detail}'),
          { provider: this.name, detail: said },
        );
      case 404:
        return new AssistantError(
          'model',
          msg(
            'The model “{model}” is not available from {provider} for this key. Choose another model.',
          ),
          { provider: this.name, model },
        );
      case 413:
        return new AssistantError(
          'too-large',
          msg('This diagram is too large to send to the assistant.'),
        );
      case 429:
        return new AssistantError(
          'busy',
          msg(
            '{provider} is turning requests for this key away for now (a rate or spending limit). Try again later.',
          ),
          { provider: this.name, model },
        );
      default:
        if (response.status >= 500) {
          return new AssistantError(
            'busy',
            msg(
              '{provider} is having trouble at the moment. Try again shortly.',
            ),
            { provider: this.name, model },
          );
        }
        // (Some providers answer an unknown model with 400.)
        if (
          /model/i.test(said) &&
          /(not|exist|found|invalid|support)/i.test(said)
        ) {
          return new AssistantError(
            'model',
            msg(
              'The model “{model}” is not available from {provider} for this key. Choose another model.',
            ),
            { provider: this.name, model },
          );
        }
        return new AssistantError(
          'other',
          msg('{provider} could not take this request. {detail}'),
          { provider: this.name, detail: said },
        );
    }
  }

  async ask(
    request: AssistantRequest,
    { key, signal, onProgress }: AskOptions,
  ): Promise<AssistantReply> {
    const response = await this.request(
      '/chat/completions',
      key,
      {
        method: 'POST',
        signal,
        body: JSON.stringify({
          model: request.model,
          stream: true,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: request.image
                ? [
                    {
                      type: 'image_url',
                      image_url: {
                        url: `data:${request.image.mediaType};base64,${request.image.data}`,
                      },
                    },
                    { type: 'text', text: userMessage(request) },
                  ]
                : userMessage(request),
            },
          ],
        }),
      },
      request.model,
      request.image !== undefined,
    );

    let text = '';
    let finish: string | null = null;
    let usage = { inputTokens: 0, outputTokens: 0 };
    try {
      for await (const chunk of this.events(response)) {
        if (chunk.error) {
          throw new AssistantError(
            'other',
            msg('{provider} could not take this request. {detail}'),
            { provider: this.name, detail: chunk.error.message ?? '' },
          );
        }
        const choice = chunk.choices?.[0];
        const added = choice?.delta?.content;
        if (added) {
          text += added;
          onProgress?.(text.length);
        }
        if (choice?.finish_reason) finish = choice.finish_reason;
        if (chunk.usage) {
          usage = {
            inputTokens: chunk.usage.prompt_tokens ?? 0,
            outputTokens: chunk.usage.completion_tokens ?? 0,
          };
        }
      }
    } catch (error) {
      if (error instanceof AssistantError) throw error;
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new AssistantError('stopped', 'Stopped.');
      }
      throw new AssistantError(
        'network',
        msg(
          'Could not reach {provider}. Check your connection; a browser extension or a company network may be blocking it.',
        ),
        { provider: this.name },
      );
    }

    if (finish === 'content_filter') {
      throw new AssistantError(
        'refused',
        msg('{provider} declined this request.'),
        { provider: this.name },
      );
    }
    const read = readReply(text);
    if (
      read.kind === 'cut-off' ||
      (finish === 'length' && read.kind !== 'diagram')
    ) {
      throw new AssistantError(
        'cut-off',
        msg(
          'The answer was cut off: this diagram is too long for the assistant to write out in one go.',
        ),
      );
    }
    if (read.kind === 'message' && read.text === '') {
      throw new AssistantError(
        'other',
        msg('{provider} gave no answer. Try again.'),
        { provider: this.name },
      );
    }
    return { ...read, usage };
  }

  /** The server-sent events of a streamed answer, as parsed chunks. */
  private async *events(response: Response): AsyncGenerator<StreamChunk> {
    const reader = response.body?.getReader();
    if (!reader) return;
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let end: number;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end).replace(/\r$/, '');
        buffer = buffer.slice(end + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '' || data === '[DONE]') continue;
        try {
          yield JSON.parse(data) as StreamChunk;
        } catch {
          // A comment or a keep-alive: not a chunk.
        }
      }
      if (done) return;
    }
  }

  async models(key: string): Promise<string[]> {
    const response = await this.request('/models', key);
    const body = (await response.json()) as { data?: Array<{ id?: string }> };
    return (body.data ?? [])
      .map((model) => (model.id ?? '').replace(/^models\//, ''))
      .filter((id) => id !== '')
      .sort((a, b) => a.localeCompare(b));
  }

  async check(key: string, model: string): Promise<string> {
    if (this.provider.keyCheckPath) {
      await this.request(this.provider.keyCheckPath, key);
    }
    const ids = await this.models(key);
    if (!ids.includes(model)) {
      throw new AssistantError(
        'model',
        msg(
          'The model “{model}” is not available from {provider} for this key. Choose another model.',
        ),
        { provider: this.name, model },
      );
    }
    return model;
  }
}
