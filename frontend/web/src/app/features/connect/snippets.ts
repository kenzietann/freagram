import { MCP_SERVER_NAME } from '@freagram/shared';
import { msg } from '../../core/i18n/i18n.service';

/** Stands in for the key wherever the user has not created one on the page. */
export const KEY_PLACEHOLDER = 'YOUR_API_KEY';

export interface ClientSetup {
  id: string;
  /** Tab label. */
  label: string;
  /** What to do with the snippet. */
  intro: string;
  /** Where the snippet goes, if it is a file. */
  file?: string;
  language: 'bash' | 'json';
  snippet: string;
  /** Something worth knowing afterwards. */
  note: string;
}

const pretty = (value: unknown) => JSON.stringify(value, null, 2);

/**
 * Copy-paste setup for the clients people actually use. Each snippet is
 * complete: with a key filled in, pasting it is all there is to do.
 */
export function clientSetups(mcpUrl: string, key: string): ClientSetup[] {
  const authorization = `Bearer ${key}`;
  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      intro: msg('Run this once in a terminal:'),
      language: 'bash',
      snippet: `claude mcp add --transport http ${MCP_SERVER_NAME} ${mcpUrl} --header "Authorization: ${authorization}"`,
      note: msg(
        'Then start Claude Code and type /mcp: Freagram should be listed as connected.',
      ),
    },
    {
      id: 'cursor',
      label: 'Cursor',
      intro: msg('Add Freagram to your MCP servers:'),
      file: '~/.cursor/mcp.json',
      language: 'json',
      snippet: pretty({
        mcpServers: {
          [MCP_SERVER_NAME]: {
            url: mcpUrl,
            headers: { Authorization: authorization },
          },
        },
      }),
      note: msg(
        'Use the file in your home folder rather than a project’s .cursor/mcp.json: a key in a project file is easily committed by accident.',
      ),
    },
    {
      id: 'vscode',
      label: 'VS Code',
      intro: msg('Add Freagram to the workspace’s MCP servers:'),
      file: '.vscode/mcp.json',
      language: 'json',
      snippet: pretty({
        inputs: [
          {
            type: 'promptString',
            id: 'freagram-key',
            description: 'Freagram API key',
            password: true,
          },
        ],
        servers: {
          [MCP_SERVER_NAME]: {
            type: 'http',
            url: mcpUrl,
            headers: { Authorization: 'Bearer ${input:freagram-key}' },
          },
        },
      }),
      note: msg(
        'VS Code asks for the key the first time and keeps it in its secret storage, so the key never ends up in the file.',
      ),
    },
    {
      id: 'claude-desktop',
      label: 'Claude Desktop',
      intro: msg(
        'Claude Desktop starts MCP servers as local commands; the mcp-remote bridge (needs Node.js) connects it to Freagram:',
      ),
      file: 'claude_desktop_config.json',
      language: 'json',
      snippet: pretty({
        mcpServers: {
          [MCP_SERVER_NAME]: {
            command: 'npx',
            args: [
              '-y',
              'mcp-remote',
              mcpUrl,
              '--header',
              'Authorization:${AUTH_HEADER}',
            ],
            env: { AUTH_HEADER: authorization },
          },
        },
      }),
      note: msg(
        'Open the file from Claude Desktop’s Settings → Developer → Edit Config, and restart Claude Desktop afterwards. Simpler: add Freagram as a connector with a sign-in (above); no key or Node.js needed.',
      ),
    },
    {
      id: 'other',
      label: 'Other clients',
      intro: msg(
        'Any client that speaks MCP over Streamable HTTP works: give it the server address and an Authorization header. To check the connection by hand:',
      ),
      language: 'bash',
      snippet: [
        `curl -s ${mcpUrl} \\`,
        `  -H "Authorization: ${authorization}" \\`,
        '  -H "Content-Type: application/json" \\',
        '  -H "Accept: application/json, text/event-stream" \\',
        `  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
      ].join('\n'),
      note: msg(
        'The answer lists the tools the key may use. The server is stateless: there is no session to open first.',
      ),
    },
  ];
}
