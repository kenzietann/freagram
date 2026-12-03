import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  API_SCOPES,
  MCP_PATH,
  OAUTH_AUTHORIZATION_SERVER_METADATA_PATH,
  OAUTH_AUTHORIZE_PATH,
  OAUTH_DEFAULT_SCOPES,
  OAUTH_PROTECTED_RESOURCE_METADATA_PATH,
  OAUTH_REGISTER_PATH,
  OAUTH_REVOKE_PATH,
  OAUTH_TOKEN_PATH,
  type OAuthAuthorizationRequestDto,
  type OAuthAuthorizeAnswerDto,
  type OAuthConnectionDto,
  type OAuthRedirectDto,
} from '@freagram/shared';
import type { Request, Response } from 'express';
import { UuidPipe } from '../common/http';
import { AppConfig } from '../config/app-config';
import { CurrentSession, NoAuth, SessionOnly } from '../auth/decorators';
import type { UserPrincipal } from '../auth/principal';
import type { ClientCredentials } from './oauth-clients.service';
import { OAuthClientsService } from './oauth-clients.service';
import { OAuthDecisionBody } from './oauth.dto';
import { OAuthError } from './oauth-error';
import { OAuthService, UnredirectableError } from './oauth.service';

const REQUEST_PARAMS = [
  'response_type',
  'client_id',
  'redirect_uri',
  'scope',
  'state',
  'code_challenge',
  'code_challenge_method',
  'resource',
] as const;

/**
 * The parameters of an authorization request, as strings. A parameter that
 * comes twice is an error (RFC 6749 §3.1), not a choice.
 */
function requestParams(
  source: Record<string, unknown>,
): OAuthAuthorizationRequestDto {
  const params: Record<string, string> = {};
  for (const name of REQUEST_PARAMS) {
    const value = source[name];
    if (value === undefined) continue;
    if (typeof value !== 'string') {
      throw new UnredirectableError(
        'invalid_request',
        `${name} is given twice.`,
      );
    }
    params[name] = value;
  }
  return params;
}

/** A form body's fields, as strings; anything repeated or nested is dropped. */
function formFields(body: unknown): Record<string, string | undefined> {
  const fields: Record<string, string | undefined> = {};
  if (typeof body !== 'object' || body === null) return fields;
  for (const [name, value] of Object.entries(body as Record<string, unknown>)) {
    if (typeof value === 'string') fields[name] = value;
  }
  return fields;
}

/**
 * How the app authenticates at the token endpoint: HTTP Basic, the secret in
 * the form, or (a public app) its id alone.
 */
function clientCredentials(
  request: Request,
  fields: Record<string, string | undefined>,
): ClientCredentials {
  const header = request.get('authorization');
  if (header && /^Basic /i.test(header)) {
    const decoded = Buffer.from(header.slice(6).trim(), 'base64').toString(
      'utf8',
    );
    const colon = decoded.indexOf(':');
    if (colon < 0) {
      throw new OAuthError(
        'invalid_client',
        'Malformed Basic credentials.',
        401,
      );
    }
    let clientId: string;
    let secret: string;
    try {
      clientId = decodeURIComponent(
        decoded.slice(0, colon).replace(/\+/g, ' '),
      );
      secret = decodeURIComponent(decoded.slice(colon + 1).replace(/\+/g, ' '));
    } catch {
      throw new OAuthError(
        'invalid_client',
        'Malformed Basic credentials.',
        401,
      );
    }
    if (fields['client_id'] !== undefined && fields['client_id'] !== clientId) {
      throw new OAuthError('invalid_request', 'Two different client_ids.');
    }
    return { clientId, secret, method: 'client_secret_basic' };
  }
  const clientId = fields['client_id'];
  if (!clientId) {
    throw new OAuthError('invalid_client', 'client_id is missing.', 401);
  }
  if (fields['client_secret'] !== undefined) {
    return {
      clientId,
      secret: fields['client_secret'],
      method: 'client_secret_post',
    };
  }
  return { clientId, method: 'none' };
}

/** Answers in the OAuth way, never cached. */
function send(response: Response, status: number, body: unknown): void {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Pragma', 'no-cache');
  response.status(status).json(body);
}

function sendError(response: Response, error: unknown): void {
  if (!(error instanceof OAuthError)) throw error;
  if (error.status === 401) {
    response.setHeader('WWW-Authenticate', 'Basic realm="Freagram"');
  }
  send(response, error.status, error.body());
}

/** What the consent page shows when there is no app to send the browser back to. */
function pageError(error: unknown): never {
  if (error instanceof OAuthError) {
    throw new BadRequestException({
      code: `oauth_${error.error}`,
      message: error.description,
    });
  }
  throw error;
}

/**
 * Freagram's OAuth 2.1 authorization server, for the MCP server:
 *
 *  - the documents that describe it and the MCP server (RFC 8414, RFC 9728);
 *  - registration (RFC 7591), the token endpoint and revocation (RFC 7009),
 *    which apps call from their own servers;
 *  - what the consent page asks and answers, for the signed-in person;
 *  - the connected apps, in settings.
 */
@ApiExcludeController()
@Controller()
export class OAuthController {
  constructor(
    private readonly config: AppConfig,
    private readonly oauth: OAuthService,
    private readonly clients: OAuthClientsService,
  ) {}

  // --- Discovery -----------------------------------------------------------------

  /**
   * The MCP server as an OAuth-protected resource (RFC 9728). Served at the
   * address with the resource's path inserted, and at the bare one too:
   * apps look in both places.
   */
  @NoAuth()
  @Get([
    OAUTH_PROTECTED_RESOURCE_METADATA_PATH,
    `${OAUTH_PROTECTED_RESOURCE_METADATA_PATH}${MCP_PATH}`,
  ])
  protectedResource(@Res() response: Response): void {
    const { issuer, resource } = this.config.oauthServer;
    response.setHeader('Cache-Control', 'public, max-age=3600');
    response.json({
      resource,
      authorization_servers: [issuer],
      // What an app needs to ask for (MCP spec: the minimal set). Sharing is
      // offered on the consent page, to tick there.
      scopes_supported: [...OAUTH_DEFAULT_SCOPES],
      bearer_methods_supported: ['header'],
      resource_name: 'Freagram',
      resource_documentation: `${issuer}/connect`,
    });
  }

  /** The authorization server (RFC 8414). */
  @NoAuth()
  @Get(OAUTH_AUTHORIZATION_SERVER_METADATA_PATH)
  authorizationServer(@Res() response: Response): void {
    const { issuer } = this.config.oauthServer;
    const clientAuth = ['none', 'client_secret_post', 'client_secret_basic'];
    response.setHeader('Cache-Control', 'public, max-age=3600');
    response.json({
      issuer,
      authorization_endpoint: `${issuer}${OAUTH_AUTHORIZE_PATH}`,
      token_endpoint: `${issuer}${OAUTH_TOKEN_PATH}`,
      registration_endpoint: `${issuer}${OAUTH_REGISTER_PATH}`,
      revocation_endpoint: `${issuer}${OAUTH_REVOKE_PATH}`,
      scopes_supported: [...API_SCOPES],
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: clientAuth,
      revocation_endpoint_auth_methods_supported: clientAuth,
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      service_documentation: `${issuer}/connect`,
    });
  }

  // --- What apps call ------------------------------------------------------------

  @NoAuth()
  @Post(OAUTH_REGISTER_PATH.replace(/^\/api\//, ''))
  async register(
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    try {
      send(response, 201, await this.clients.register(body));
    } catch (error) {
      sendError(response, error);
    }
  }

  @NoAuth()
  @Post(OAUTH_TOKEN_PATH.replace(/^\/api\//, ''))
  async token(
    @Req() request: Request,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    try {
      if (!request.is('application/x-www-form-urlencoded')) {
        throw new OAuthError(
          'invalid_request',
          'Send the token request as application/x-www-form-urlencoded.',
        );
      }
      const fields = formFields(body);
      const credentials = clientCredentials(request, fields);
      send(response, 200, await this.oauth.token(fields, credentials));
    } catch (error) {
      sendError(response, error);
    }
  }

  @NoAuth()
  @Post(OAUTH_REVOKE_PATH.replace(/^\/api\//, ''))
  async revoke(
    @Req() request: Request,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    try {
      const fields = formFields(body);
      const token = fields['token'];
      if (!token) throw new OAuthError('invalid_request', 'token is missing.');
      await this.oauth.revoke(token, clientCredentials(request, fields));
      send(response, 200, {});
    } catch (error) {
      sendError(response, error);
    }
  }

  // --- The consent page ----------------------------------------------------------

  /** What to ask the person, for the authorization request in the query. */
  @SessionOnly()
  @Get('v1/oauth/authorize')
  async describe(
    @Query() query: Record<string, unknown>,
  ): Promise<OAuthAuthorizeAnswerDto> {
    try {
      return await this.oauth.describe(requestParams(query));
    } catch (error) {
      return pageError(error);
    }
  }

  /** The person's answer. Where to send the browser comes back. */
  @SessionOnly()
  @Post('v1/oauth/authorize')
  @HttpCode(200)
  async decide(
    @CurrentSession() session: UserPrincipal,
    @Body() body: OAuthDecisionBody,
  ): Promise<OAuthRedirectDto> {
    try {
      return await this.oauth.decide(session.userId, {
        ...requestParams(body as unknown as Record<string, unknown>),
        approve: body.approve,
        scopes: body.scopes,
      });
    } catch (error) {
      return pageError(error);
    }
  }

  // --- Connected apps ------------------------------------------------------------

  @SessionOnly()
  @Get('v1/oauth/connections')
  connections(
    @CurrentSession() session: UserPrincipal,
  ): Promise<OAuthConnectionDto[]> {
    return this.oauth.connections(session.userId);
  }

  @SessionOnly()
  @Delete('v1/oauth/connections/:id')
  @HttpCode(204)
  disconnect(
    @CurrentSession() session: UserPrincipal,
    @Param('id', UuidPipe) id: string,
  ): Promise<void> {
    return this.oauth.disconnect(session.userId, id);
  }
}
