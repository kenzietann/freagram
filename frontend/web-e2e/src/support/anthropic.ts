import type { Page, Request, Route } from '@playwright/test';

/**
 * A stand-in for Anthropic's API, at the network: the browser tests never
 * call the real one. Everything else is real — the page, its Content
 * Security Policy, Anthropic's own SDK and the way it talks.
 */

/** A made-up key. It opens nothing anywhere. */
export const TEST_AI_KEY =
  'sk-ant-api03-e2e-test-key-not-a-real-one-00000000000000E2EK';

export const ANTHROPIC_API = 'https://api.anthropic.com';

/** A request the page made to Anthropic. */
export interface AnthropicCall {
  method: string;
  path: string;
  headers: Record<string, string>;
  /** The JSON body of a POST. */
  body: {
    model?: string;
    stream?: boolean;
    system?: string;
    max_tokens?: number;
    messages?: Array<{ role: string; content: string }>;
    [name: string]: unknown;
  } | null;
}

type Answer =
  | { text: string; inputTokens?: number; outputTokens?: number }
  | { status: number; type: string; message: string }
  | { model: string; name: string };

/** What a browser needs to see to accept an answer from another origin. */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

/** An answer as Anthropic streams it: server-sent events. */
function streamed(text: string, inputTokens = 250, outputTokens = 60): string {
  const events: Array<Record<string, unknown>> = [
    {
      type: 'message_start',
      message: {
        id: 'msg_e2e',
        type: 'message',
        role: 'assistant',
        model: 'claude-sonnet-5-5',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: inputTokens, output_tokens: 1 },
      },
    },
    {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'text', text: '' },
    },
  ];
  for (let at = 0; at < text.length; at += 30) {
    events.push({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text: text.slice(at, at + 30) },
    });
  }
  events.push(
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { output_tokens: outputTokens },
    },
    { type: 'message_stop' },
  );
  return events
    .map(
      (event) =>
        `event: ${String(event['type'])}\ndata: ${JSON.stringify(event)}\n\n`,
    )
    .join('');
}

/** A diagram in an answer, the way the assistant is asked to give one. */
export const aDiagramAnswer = (code: string, note = 'Done.') =>
  `${note}\n\n\`\`\`mermaid\n${code.trimEnd()}\n\`\`\``;

async function fulfil(route: Route, answer: Answer): Promise<void> {
  if ('text' in answer) {
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'text/event-stream' },
      body: streamed(answer.text, answer.inputTokens, answer.outputTokens),
    });
  } else if ('status' in answer) {
    await route.fulfill({
      status: answer.status,
      // (Not worth trying again: the tests need not wait for the retries.)
      headers: {
        ...CORS,
        'content-type': 'application/json',
        'x-should-retry': 'false',
      },
      body: JSON.stringify({
        type: 'error',
        error: { type: answer.type, message: answer.message },
      }),
    });
  } else {
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({
        id: answer.model,
        type: 'model',
        display_name: answer.name,
        created_at: '2026-01-01T00:00:00Z',
      }),
    });
  }
}

/**
 * Answers every request the page makes to Anthropic. `respond` decides
 * what with; the calls made are returned for the test to look at.
 */
export async function stubAnthropic(
  page: Page,
  respond: (call: AnthropicCall, index: number) => Answer,
): Promise<AnthropicCall[]> {
  const calls: AnthropicCall[] = [];
  await page.route(`${ANTHROPIC_API}/**`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    const call: AnthropicCall = {
      method: request.method(),
      path: new URL(request.url()).pathname,
      headers: await request.allHeaders(),
      body: request.postData()
        ? (request.postDataJSON() as AnthropicCall['body'])
        : null,
    };
    calls.push(call);
    await fulfil(route, respond(call, calls.length - 1));
  });
  return calls;
}

/**
 * Watches everything the page sends anywhere but to Anthropic, and collects
 * what mentions `secret` — in an address, a header or a body. A test ends by
 * expecting the list to be empty: the key is nobody else's business.
 */
export function watchForLeaks(page: Page, secret: string): string[] {
  const leaks: string[] = [];
  const look = async (request: Request) => {
    if (request.url().startsWith(ANTHROPIC_API)) return;
    const headers = await request.allHeaders().catch(() => ({}));
    const sent = [
      request.url(),
      JSON.stringify(headers),
      request.postData() ?? '',
    ].join('\n');
    if (sent.includes(secret))
      leaks.push(`${request.method()} ${request.url()}`);
  };
  page.on('request', (request) => void look(request));
  page.on('websocket', (socket) => {
    if (socket.url().includes(secret)) leaks.push(`WS ${socket.url()}`);
    socket.on('framesent', (frame) => {
      const payload =
        typeof frame.payload === 'string'
          ? frame.payload
          : frame.payload.toString('latin1');
      if (payload.includes(secret)) leaks.push(`WS frame to ${socket.url()}`);
    });
  });
  return leaks;
}

/** Puts the key where the settings page would: in this browser, for this person. */
export async function giveKey(page: Page, key = TEST_AI_KEY): Promise<void> {
  await page.evaluate(async (value) => {
    const me = (await (await fetch('/api/v1/me')).json()) as {
      user: { id: string };
    };
    localStorage.setItem(`freagram.ai.key.${me.user.id}`, value);
  }, key);
}
