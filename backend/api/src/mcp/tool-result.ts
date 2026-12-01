import { HttpException, Logger } from '@nestjs/common';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

const logger = new Logger('Mcp');

/** A tool's answer as JSON text: what every agent can read. */
export function json(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

/**
 * A tool's failure, as an answer the agent can act on: a stable `code`, what
 * went wrong, and — where there is one — what to do about it.
 */
export function failure(
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
): CallToolResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify({ error: { code, message, ...extra } }, null, 2),
      },
    ],
  };
}

export function isToolResult(value: unknown): value is CallToolResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { content?: unknown }).content)
  );
}

/** What an agent should do next, for the errors where that is not obvious. */
const HINTS: Record<string, (body: Record<string, unknown>) => string> = {
  version_conflict: (body) =>
    `Someone else changed the diagram. It is now at version ${String(body['currentVersion'])}: ` +
    'call get_diagram to read the current code, re-apply your change to it, ' +
    `then call update_diagram with version ${String(body['currentVersion'])}.`,
  version_required: () =>
    'Call get_diagram first and pass the version it returns.',
  diagram_not_found: () =>
    'Check the id with list_diagrams or search_diagrams. A diagram that is not yours and not shared with you cannot be seen at all.',
  insufficient_access: () =>
    'This diagram is shared with you, but not with enough rights for this. You can still read it, and create_diagram makes a copy of your own.',
  folder_not_found: () => 'Check the id with list_folders.',
  version_not_found: () =>
    'Check the version_id with get_diagram_history (it is the "id" of an entry, not its number).',
  not_in_trash: () =>
    'Call delete_diagram without "permanent" first: that moves it to the trash.',
  invalid_diagram: () =>
    'Fix the line reported in diagramError (validate_mermaid checks code without saving it), then try again.',
  renderer_busy: () => 'Wait a couple of seconds and try again.',
  renderer_unavailable: () =>
    'Rendering is temporarily unavailable. Try again later.',
  render_timeout: () =>
    'The diagram is too large to draw in time. Split it into smaller diagrams.',
  rate_limited: () => 'Wait before calling again.',
};

/**
 * Turns whatever a service threw into a tool failure. The services' own
 * errors (not found, conflict, too little access…) keep their codes and
 * messages; anything unexpected is reported without its details.
 */
export function toToolError(error: unknown): CallToolResult {
  if (error instanceof HttpException) {
    const payload = error.getResponse();
    const body =
      typeof payload === 'object' && payload !== null
        ? (payload as Record<string, unknown>)
        : {};
    const code = typeof body['code'] === 'string' ? body['code'] : 'error';
    const rawMessage = body['message'] ?? error.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.map(String).join(' ')
      : String(rawMessage);
    const extra: Record<string, unknown> = {};
    for (const key of ['currentVersion', 'diagramError', 'retryAfterSeconds']) {
      if (body[key] !== undefined) extra[key] = body[key];
    }
    const hint = HINTS[code]?.(body);
    return failure(code, message, { ...extra, ...(hint && { hint }) });
  }
  // The message of an unexpected error may quote a diagram: log its kind only.
  logger.error(
    `A tool failed unexpectedly (${error instanceof Error ? error.name : typeof error})`,
  );
  return failure('internal_error', 'Something went wrong on the server.');
}
