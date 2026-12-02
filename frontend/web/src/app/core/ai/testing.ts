import {
  type AskOptions,
  AssistantError,
  type AssistantReply,
  type AssistantRequest,
  DiagramAssistant,
} from './assistant';

/** A made-up key for tests. It opens nothing. */
export const TEST_AI_KEY =
  'sk-ant-api03-test-key-not-a-real-one-0000000000AAAA';

export const aDiagramReply = (
  code: string,
  note = 'Done.',
  usage = { inputTokens: 100, outputTokens: 20 },
): AssistantReply => ({ kind: 'diagram', code, note, usage });

export const aMessageReply = (text: string): AssistantReply => ({
  kind: 'message',
  text,
  usage: { inputTokens: 50, outputTokens: 10 },
});

/**
 * Stands in for Claude: remembers what it was asked, and answers what the
 * test tells it to — one answer after the other, or the last one again.
 */
export class FakeAssistant extends DiagramAssistant {
  readonly asked: Array<AssistantRequest & { key: string }> = [];
  readonly checked: Array<{ key: string; model: string }> = [];
  /** Answers still to give, in order: a reply, or a failure. */
  private readonly answers: Array<AssistantReply | AssistantError> = [];
  /** While set, questions wait until `release()`. */
  private waiting: Array<() => void> | null = null;
  /** The signal of the request in hand, to see whether it was stopped. */
  signal: AbortSignal | undefined;
  /** Characters to report as written before answering. */
  progress: number[] = [];

  /** Queues the next answer (or failure). */
  willAnswer(...answers: Array<AssistantReply | AssistantError>): this {
    this.answers.push(...answers);
    return this;
  }

  /** Makes it wait with its answers until `release()` is called. */
  hold(): void {
    this.waiting = [];
  }

  release(): void {
    const waiting = this.waiting ?? [];
    this.waiting = null;
    for (const go of waiting) go();
  }

  async ask(
    request: AssistantRequest,
    options: AskOptions,
  ): Promise<AssistantReply> {
    this.asked.push({ ...request, key: options.key });
    this.signal = options.signal;
    for (const written of this.progress) options.onProgress?.(written);
    if (this.waiting) {
      await new Promise<void>((resolve) => this.waiting?.push(resolve));
    }
    if (options.signal?.aborted) {
      throw new AssistantError('stopped', 'Stopped.');
    }
    const answer =
      this.answers.length > 1 ? this.answers.shift() : this.answers[0];
    if (!answer) throw new Error('FakeAssistant: no answer was prepared');
    if (answer instanceof AssistantError) throw answer;
    return answer;
  }

  check(key: string, model: string): Promise<string> {
    this.checked.push({ key, model });
    return Promise.resolve(model);
  }

  /** The models a key "can use", for the settings page's list. */
  available: string[] = [];
  models(): Promise<string[]> {
    return Promise.resolve(this.available);
  }
}
