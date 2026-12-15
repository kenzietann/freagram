import Anthropic from '@anthropic-ai/sdk';
import { AI_MODELS } from './ai-settings';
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
import { msg } from '../i18n/i18n.service';

/** The one place the key is ever sent to. (The page's CSP allows no other.) */
export const ANTHROPIC_API = 'https://api.anthropic.com';

/**
 * Room for a long diagram and for the thinking that comes before it. The
 * answer is streamed, so a long one does not run into a time-out.
 */
const MAX_TOKENS = 32_000;

/**
 * How much thought to put in. The models offered by name all take this
 * setting, and "medium" answers a request for a diagram quickly without
 * getting the syntax wrong more often. A model id somebody typed in
 * themselves gets no setting it may not know.
 */
function effortFor(
  model: string,
): Pick<Anthropic.MessageCreateParams, 'output_config'> {
  return AI_MODELS.some((known) => known.id === model)
    ? { output_config: { effort: 'medium' } }
    : {};
}

/** Says what went wrong in words that can be shown to the person. */
function explain(error: unknown, model: string): AssistantError {
  if (error instanceof AssistantError) return error;
  if (error instanceof Anthropic.APIUserAbortError) {
    return new AssistantError('stopped', 'Stopped.');
  }
  if (error instanceof Anthropic.AuthenticationError) {
    return new AssistantError(
      'key',
      msg(
        'Anthropic did not accept this API key. Check that it is complete and still active.',
      ),
    );
  }
  if (error instanceof Anthropic.PaymentRequiredError) {
    return new AssistantError(
      'billing',
      msg(
        'Anthropic reports a billing problem for this key. Check the plan and the credit of its account.',
      ),
    );
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new AssistantError(
      'permission',
      error.apiMessage
        ? `Anthropic does not allow this with your key: ${error.apiMessage}`
        : 'Anthropic does not allow this with your key.',
    );
  }
  if (error instanceof Anthropic.NotFoundError) {
    return new AssistantError(
      'model',
      `The model “${model}” is not available for this key. Choose another model.`,
    );
  }
  if (error instanceof Anthropic.ContentTooLargeError) {
    return new AssistantError(
      'too-large',
      msg('This diagram is too large to send to the assistant.'),
    );
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AssistantError(
      'busy',
      msg(
        'Anthropic is turning requests for this key away for now (a rate or spending limit). Try again later.',
      ),
    );
  }
  if (error instanceof Anthropic.InternalServerError) {
    // (Includes "overloaded".)
    return new AssistantError(
      'busy',
      msg('Anthropic is having trouble at the moment. Try again shortly.'),
    );
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new AssistantError(
      'network',
      msg('Anthropic took too long to answer. Try again.'),
    );
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new AssistantError(
      'network',
      msg(
        'Could not reach Anthropic. Check your connection; a browser extension or a company network may be blocking api.anthropic.com.',
      ),
    );
  }
  if (error instanceof Anthropic.APIError) {
    // What Anthropic says about it is the most useful thing there is to show.
    return new AssistantError(
      'other',
      error.apiMessage
        ? `Anthropic could not take this request: ${error.apiMessage}`
        : 'Anthropic could not take this request.',
    );
  }
  return new AssistantError(
    'other',
    msg('The assistant failed unexpectedly. Try again.'),
  );
}

/**
 * Asks Claude, through Anthropic's own SDK, from the browser.
 *
 * The SDK refuses to run in a browser unless told that this is meant
 * (`dangerouslyAllowBrowser`), because an application's own key must never
 * be shipped to its users. Here there is no such key: each person brings
 * their own, it stays in their browser, and it is sent to Anthropic and
 * nowhere else. That is the one case in which calling the API from a page
 * is sound.
 */
export class AnthropicAssistant extends DiagramAssistant {
  /** `fetchWith` replaces the network in tests. */
  constructor(private readonly fetchWith?: typeof fetch) {
    super();
  }

  private client(key: string): Anthropic {
    return new Anthropic({
      apiKey: key,
      // Said outright, so that nothing else (an environment variable, where
      // there is such a thing) can ever decide where the key is sent, or
      // send another credential in its place.
      baseURL: ANTHROPIC_API,
      authToken: null,
      dangerouslyAllowBrowser: true,
      ...(this.fetchWith && { fetch: this.fetchWith }),
    });
  }

  async ask(
    request: AssistantRequest,
    { key, signal, onProgress }: AskOptions,
  ): Promise<AssistantReply> {
    let message: Anthropic.Message;
    try {
      const stream = this.client(key).messages.stream(
        {
          model: request.model,
          max_tokens: MAX_TOKENS,
          system: SYSTEM_PROMPT,
          messages: [
            {
              role: 'user',
              content: request.image
                ? [
                    {
                      type: 'image',
                      source: {
                        type: 'base64',
                        media_type: request.image.mediaType,
                        data: request.image.data,
                      },
                    },
                    { type: 'text', text: userMessage(request) },
                  ]
                : userMessage(request),
            },
          ],
          ...effortFor(request.model),
        },
        { signal },
      );
      if (onProgress) {
        stream.on('text', (_added, soFar) => onProgress(soFar.length));
      }
      message = await stream.finalMessage();
    } catch (error) {
      throw explain(error, request.model);
    }

    if (message.stop_reason === 'refusal') {
      const why = message.stop_details?.explanation;
      throw new AssistantError(
        'refused',
        why
          ? `Claude declined this request: ${why}`
          : 'Claude declined this request.',
      );
    }
    if (message.stop_reason === 'model_context_window_exceeded') {
      throw new AssistantError(
        'too-large',
        msg('This diagram is too large for the model to work on.'),
      );
    }

    const text = message.content
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join('');
    const read = readReply(text);
    const ranOut = message.stop_reason === 'max_tokens';
    if (read.kind === 'cut-off' || (ranOut && read.kind !== 'diagram')) {
      throw new AssistantError(
        'cut-off',
        msg(
          'The answer was cut off: this diagram is too long for the assistant to write out in one go.',
        ),
      );
    }
    if (read.kind === 'message' && read.text === '') {
      throw new AssistantError('other', 'Claude gave no answer. Try again.');
    }
    const usage = {
      inputTokens:
        message.usage.input_tokens +
        (message.usage.cache_creation_input_tokens ?? 0) +
        (message.usage.cache_read_input_tokens ?? 0),
      outputTokens: message.usage.output_tokens,
    };
    return { ...read, usage };
  }

  async models(key: string): Promise<string[]> {
    try {
      const ids: string[] = [];
      for await (const model of this.client(key).models.list()) {
        ids.push(model.id);
      }
      return ids;
    } catch (error) {
      throw explain(error, '');
    }
  }

  async check(key: string, model: string): Promise<string> {
    try {
      const info = await this.client(key).models.retrieve(model);
      return info.display_name;
    } catch (error) {
      throw explain(error, model);
    }
  }
}
