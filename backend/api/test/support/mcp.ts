import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { TestApp } from './test-app';

/** Puts the test app on a real port: MCP clients speak HTTP, not supertest. */
export async function listen(testApp: TestApp): Promise<string> {
  const server = testApp.app.getHttpServer();
  if (!server.listening) await testApp.app.listen(0, '127.0.0.1');
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}/mcp`;
}

export interface ToolOutcome<T = Record<string, unknown>> {
  isError: boolean;
  /** The first text block, parsed as JSON (tools answer in JSON). */
  data: T;
  content: Array<{
    type: string;
    text?: string;
    data?: string;
    mimeType?: string;
  }>;
}

export interface McpTestClient {
  client: Client;
  /** Calls a tool and unpacks its answer. */
  call<T = Record<string, unknown>>(
    name: string,
    args?: Record<string, unknown>,
  ): Promise<ToolOutcome<T>>;
  close(): Promise<void>;
}

/** An agent, as far as the server can tell: the official MCP client + a key. */
export async function connectAgent(
  url: string,
  key: string,
): Promise<McpTestClient> {
  const client = new Client({ name: 'freagram-tests', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { Authorization: `Bearer ${key}` } },
    }),
  );
  return {
    client,
    async call<T>(name: string, args: Record<string, unknown> = {}) {
      const result = await client.callTool({ name, arguments: args });
      const content = result.content as ToolOutcome['content'];
      const text = content.find((block) => block.type === 'text')?.text ?? '';
      let data: unknown = text;
      try {
        data = JSON.parse(text);
      } catch {
        // Not JSON (e.g. SVG markup, or a validation message): keep the text.
      }
      return { isError: result.isError === true, data: data as T, content };
    },
    close: () => client.close(),
  };
}
