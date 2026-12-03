import {
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import {
  CurrentPrincipal,
  OAuthResource,
  RequireScope,
} from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { McpServerFactory } from './mcp-server.factory';

/** JSON-RPC's way of saying "this HTTP method is not offered here". */
function methodNotAllowed(response: Response): void {
  response
    .status(405)
    .setHeader('Allow', 'POST')
    .json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message:
          'This MCP server is stateless: send JSON-RPC requests with POST.',
      },
      id: null,
    });
}

/**
 * The MCP endpoint (Streamable HTTP), at `/mcp`.
 *
 * Authentication is the same API key as the REST API — or an access token
 * from Freagram's own OAuth server, for apps that connect by signing in
 * (claude.ai, ChatGPT…). Either is checked by the global guard before
 * anything here runs; what it may do is decided per tool.
 * The server keeps no sessions — each request is complete in itself — so it
 * needs no sticky routing and survives restarts unnoticed.
 */
@ApiExcludeController()
@OAuthResource()
@Controller('mcp')
export class McpController {
  constructor(private readonly servers: McpServerFactory) {}

  @Post()
  @HttpCode(200)
  // Which tools a key may call is decided tool by tool, not for the endpoint.
  @RequireScope(null)
  async handle(
    @CurrentPrincipal() principal: Principal,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    if (principal.kind !== 'apiKey') {
      throw new ForbiddenException({
        code: 'api_key_required',
        message:
          'The MCP server is for agents: authenticate with an API key (Authorization: Bearer <key>), or connect by signing in (OAuth).',
      });
    }

    const server = this.servers.create({ ...principal, via: 'mcp' });
    const transport = new StreamableHTTPServerTransport({
      // Stateless: no session id is issued or expected.
      sessionIdGenerator: undefined,
      // Plain JSON answers; nothing here needs a long-lived stream.
      enableJsonResponse: true,
    });
    response.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(request, response, request.body);
  }

  /** A stateless server has no stream to open… */
  @Get()
  @RequireScope(null)
  stream(@Res() response: Response): void {
    methodNotAllowed(response);
  }

  /** …and no session to end. */
  @Delete()
  @RequireScope(null)
  end(@Res() response: Response): void {
    methodNotAllowed(response);
  }
}
