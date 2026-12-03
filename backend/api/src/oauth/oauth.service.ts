import { createHash } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  API_SCOPES,
  type ApiScope,
  OAUTH_ACCESS_TOKEN_PATTERN,
  OAUTH_DEFAULT_SCOPES,
  OAUTH_REFRESH_TOKEN_PATTERN,
  type OAuthAuthorizationRequestDto,
  type OAuthAuthorizeAnswerDto,
  type OAuthConnectionDto,
  type OAuthDecisionDto,
  type OAuthRedirectDto,
} from '@freagram/shared';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import { randomToken, sha256Hex } from '../common/crypto';
import { AppConfig } from '../config/app-config';
import {
  OAuthClient,
  OAuthCode,
  OAuthGrant,
  OAuthToken,
} from '../database/entities';
import type { ApiKeyPrincipal } from '../auth/principal';
import {
  type ClientCredentials,
  OAuthClientsService,
} from './oauth-clients.service';
import { OAuthError } from './oauth-error';
import { canonicalResource, matchesRedirectUri } from './redirect-uris';

/** Long enough for an app's server to come back for its tokens; no longer. */
const CODE_TTL_MS = 2 * 60 * 1000;
/**
 * A refresh token used twice within this long is a retry (a lost answer),
 * not a theft: refused, without disconnecting the app.
 */
const ROTATION_GRACE_MS = 10_000;
/** `lastUsedAt` is only as precise as this: one write a minute at most. */
const LAST_USED_GRANULARITY_MS = 60_000;
const PKCE_VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
const PKCE_CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const MAX_STATE_LENGTH = 2048;

/** A request the person may be asked about. */
interface ValidRequest {
  client: OAuthClient;
  redirectUri: string;
  state: string | undefined;
  scopes: ApiScope[];
  codeChallenge: string;
  resource: string;
}

/** The token response (RFC 6749 §5.1). */
export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

/** A failure the browser cannot be sent back to the app with. */
export class UnredirectableError extends OAuthError {}

/** Read always comes with anything else: every answer shows the diagram. */
function withRead(scopes: Iterable<ApiScope>): ApiScope[] {
  const set = new Set(scopes);
  if (set.size > 0) set.add('diagrams:read');
  return API_SCOPES.filter((scope) => set.has(scope));
}

/**
 * The scopes of a `scope` parameter. Ones Freagram does not know (an app
 * may ask everyone for `openid` or `offline_access`) are left out, as RFC
 * 6749 §3.3 allows; nothing known asked for means the default.
 */
export function parseScopes(value: string | undefined): ApiScope[] {
  const known = (value ?? '')
    .split(' ')
    .filter((scope): scope is ApiScope =>
      (API_SCOPES as readonly string[]).includes(scope),
    );
  return withRead(known.length > 0 ? known : OAUTH_DEFAULT_SCOPES);
}

function s256(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

/**
 * Freagram's OAuth 2.1 authorization server, for its MCP server: the
 * authorization request and the person's answer, the token endpoint,
 * revocation, checking access tokens, and the list of connected apps.
 */
@Injectable()
export class OAuthService {
  /** When each grant's `lastUsedAt` was last written by this process. */
  private readonly touched = new Map<string, number>();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: AppConfig,
    private readonly clients: OAuthClientsService,
  ) {}

  private get issuer(): string {
    return this.config.oauthServer.issuer;
  }

  // --- The authorization request -------------------------------------------------

  /** What the consent page should show, or where to send the browser instead. */
  async describe(
    request: OAuthAuthorizationRequestDto,
  ): Promise<OAuthAuthorizeAnswerDto> {
    const checked = await this.check(request);
    if ('redirectTo' in checked) {
      return { kind: 'redirect', redirectTo: checked.redirectTo };
    }
    const { client } = checked;
    return {
      kind: 'consent',
      details: {
        client: {
          name: client.clientName,
          redirectHost: new URL(checked.redirectUri).host,
          registration: client.registration,
          uri: client.clientUri,
        },
        requestedScopes: checked.scopes,
      },
    };
  }

  /** The person's answer: back to the app with a code, or with a refusal. */
  async decide(
    userId: string,
    decision: OAuthDecisionDto,
  ): Promise<OAuthRedirectDto> {
    const checked = await this.check(decision);
    if ('redirectTo' in checked) return checked;
    if (!decision.approve) {
      return {
        redirectTo: this.redirect(checked.redirectUri, {
          error: 'access_denied',
          error_description: 'The person declined to connect the app.',
          state: checked.state,
        }),
      };
    }
    // The person may tick more or less than was asked for, within Freagram's scopes.
    const scopes = withRead(
      (decision.scopes ?? checked.scopes).filter((scope) =>
        (API_SCOPES as readonly string[]).includes(scope),
      ),
    );
    if (scopes.length === 0) {
      throw new UnredirectableError(
        'invalid_scope',
        'Choose at least one thing the app may do.',
      );
    }

    const code = randomToken(32);
    await this.dataSource.getRepository(OAuthCode).save({
      codeHash: sha256Hex(code),
      userId,
      oauthClientId: checked.client.id,
      redirectUri: checked.redirectUri,
      scopes,
      codeChallenge: checked.codeChallenge,
      resource: checked.resource,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    });
    return {
      redirectTo: this.redirect(checked.redirectUri, {
        code,
        state: checked.state,
      }),
    };
  }

  /**
   * Checks an authorization request in the order OAuth requires: who the app
   * is and where it wants the browser back come first, and nothing is sent
   * anywhere until both are known to belong together (RFC 6749 §4.1.2.1).
   * After that, problems go back to the app as an error redirect.
   */
  private async check(
    request: OAuthAuthorizationRequestDto,
  ): Promise<ValidRequest | OAuthRedirectDto> {
    if (!request.client_id) {
      throw new UnredirectableError('invalid_request', 'client_id is missing.');
    }
    let client: OAuthClient;
    try {
      client = await this.clients.forAuthorization(request.client_id);
    } catch (error) {
      if (error instanceof OAuthError) {
        throw new UnredirectableError(error.error, error.description);
      }
      throw error;
    }

    let redirectUri: string;
    if (request.redirect_uri) {
      if (!matchesRedirectUri(request.redirect_uri, client.redirectUris)) {
        throw new UnredirectableError(
          'invalid_request',
          'The redirect_uri is not one this app registered.',
        );
      }
      redirectUri = request.redirect_uri;
    } else if (client.redirectUris.length === 1) {
      redirectUri = client.redirectUris[0];
    } else {
      throw new UnredirectableError(
        'invalid_request',
        'redirect_uri is missing.',
      );
    }

    const state = request.state;
    const fail = (error: string, description: string): OAuthRedirectDto => ({
      redirectTo: this.redirect(redirectUri, {
        error,
        error_description: description,
        state: state && state.length <= MAX_STATE_LENGTH ? state : undefined,
      }),
    });

    if (state !== undefined && state.length > MAX_STATE_LENGTH) {
      return fail('invalid_request', 'state is too long.');
    }
    if (request.response_type !== 'code') {
      return fail(
        'unsupported_response_type',
        'Only the "code" response type is supported.',
      );
    }
    if (!request.code_challenge) {
      return fail('invalid_request', 'PKCE is required: send code_challenge.');
    }
    if (request.code_challenge_method !== 'S256') {
      return fail(
        'invalid_request',
        'PKCE must use code_challenge_method=S256.',
      );
    }
    if (!PKCE_CHALLENGE.test(request.code_challenge)) {
      return fail('invalid_request', 'code_challenge is malformed.');
    }
    const resource = this.resourceOf(request.resource);
    if (!resource) {
      return fail(
        'invalid_target',
        `This server only issues tokens for ${this.config.oauthServer.resource}.`,
      );
    }
    return {
      client,
      redirectUri,
      state,
      scopes: parseScopes(request.scope),
      codeChallenge: request.code_challenge,
      resource,
    };
  }

  /** The MCP server's own identifier, if `requested` names it (or nothing). */
  private resourceOf(requested: string | undefined): string | null {
    const own = this.config.oauthServer.resource;
    if (requested === undefined || requested === '') return own;
    return canonicalResource(requested) === canonicalResource(own) ? own : null;
  }

  /** The redirect URI with the answer added — and `iss` (RFC 9207), always. */
  private redirect(
    redirectUri: string,
    params: Record<string, string | undefined>,
  ): string {
    const url = new URL(redirectUri);
    for (const [name, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(name, value);
    }
    url.searchParams.set('iss', this.issuer);
    return url.toString();
  }

  // --- The token endpoint --------------------------------------------------------

  async token(
    params: Record<string, string | undefined>,
    credentials: ClientCredentials,
  ): Promise<TokenResponse> {
    const grantType = params['grant_type'];
    if (grantType !== 'authorization_code' && grantType !== 'refresh_token') {
      throw new OAuthError(
        'unsupported_grant_type',
        'Only authorization_code and refresh_token are supported.',
      );
    }
    const client = await this.clients.authenticate(credentials);
    if (
      params['resource'] !== undefined &&
      this.resourceOf(params['resource']) === null
    ) {
      throw new OAuthError(
        'invalid_target',
        `This server only issues tokens for ${this.config.oauthServer.resource}.`,
      );
    }
    return grantType === 'authorization_code'
      ? this.exchangeCode(client, params)
      : this.refresh(client, params);
  }

  private async exchangeCode(
    client: OAuthClient,
    params: Record<string, string | undefined>,
  ): Promise<TokenResponse> {
    const code = params['code'];
    const verifier = params['code_verifier'];
    const invalidGrant = new OAuthError(
      'invalid_grant',
      'The authorization code is invalid, expired or already used.',
    );
    if (!code) throw new OAuthError('invalid_request', 'code is missing.');
    if (!verifier || !PKCE_VERIFIER.test(verifier)) {
      throw new OAuthError(
        'invalid_request',
        'code_verifier is missing or malformed.',
      );
    }

    // Deleted as it is read, on its own (not inside the transaction below,
    // which a failure would roll back): a code works once, whatever happens.
    const [rows] = (await this.dataSource.query(
      `DELETE FROM "oauth_codes" WHERE "code_hash" = $1 RETURNING *`,
      [sha256Hex(code)],
    )) as [Array<Record<string, unknown>>, number];
    const row = rows[0];
    if (!row) throw invalidGrant;
    const stored = {
      userId: row['user_id'] as string,
      oauthClientId: row['oauth_client_id'] as string,
      redirectUri: row['redirect_uri'] as string,
      scopes: row['scopes'] as ApiScope[],
      codeChallenge: row['code_challenge'] as string,
      resource: row['resource'] as string,
      expiresAt: new Date(row['expires_at'] as string),
    };
    if (
      stored.expiresAt.getTime() <= Date.now() ||
      stored.oauthClientId !== client.id ||
      (params['redirect_uri'] !== undefined &&
        params['redirect_uri'] !== stored.redirectUri) ||
      s256(verifier) !== stored.codeChallenge
    ) {
      throw invalidGrant;
    }

    return this.dataSource.transaction(async (manager) => {
      const grant = await manager.getRepository(OAuthGrant).save({
        userId: stored.userId,
        oauthClientId: client.id,
        scopes: stored.scopes,
        resource: stored.resource,
        lastUsedAt: null,
        revokedAt: null,
      });
      return this.issue(manager, grant);
    });
  }

  private async refresh(
    client: OAuthClient,
    params: Record<string, string | undefined>,
  ): Promise<TokenResponse> {
    const presented = params['refresh_token'] ?? '';
    const invalidGrant = new OAuthError(
      'invalid_grant',
      'The refresh token is invalid, expired or revoked.',
    );
    if (!OAUTH_REFRESH_TOKEN_PATTERN.test(presented)) throw invalidGrant;

    type Outcome =
      | null
      | { kind: 'reuse'; grantId: string }
      | { kind: 'tokens'; tokens: TokenResponse };
    const outcome = await this.dataSource.transaction(
      async (manager): Promise<Outcome> => {
        const token = await manager.getRepository(OAuthToken).findOne({
          where: { tokenHash: sha256Hex(presented), kind: 'refresh' },
          relations: { grant: true },
        });
        const grant = token?.grant;
        if (
          !token ||
          !grant ||
          grant.revokedAt ||
          grant.oauthClientId !== client.id ||
          token.expiresAt.getTime() <= Date.now()
        ) {
          return null;
        }
        if (token.rotatedAt) {
          const age = Date.now() - token.rotatedAt.getTime();
          // Used again after its successor was issued: someone else has it.
          if (age > ROTATION_GRACE_MS)
            return { kind: 'reuse', grantId: grant.id };
          return null;
        }
        const asked = params['scope'];
        if (
          asked &&
          parseScopes(asked).some((scope) => !grant.scopes.includes(scope))
        ) {
          throw new OAuthError(
            'invalid_scope',
            'A refresh cannot add scopes; connect the app again instead.',
          );
        }
        // Only one of two requests racing with the same token gets through.
        const rotated = await manager
          .getRepository(OAuthToken)
          .update(
            { id: token.id, rotatedAt: IsNull() },
            { rotatedAt: new Date() },
          );
        if (!rotated.affected) return null;
        // Tokens past their time are of no use to anyone.
        await manager.query(
          `DELETE FROM "oauth_tokens" WHERE "grant_id" = $1 AND "expires_at" < now()`,
          [grant.id],
        );
        return { kind: 'tokens', tokens: await this.issue(manager, grant) };
      },
    );

    if (outcome === null) throw invalidGrant;
    if (outcome.kind === 'reuse') {
      await this.revokeGrant(outcome.grantId);
      throw invalidGrant;
    }
    return outcome.tokens;
  }

  /** A fresh access token and refresh token for a grant. */
  private async issue(
    manager: EntityManager,
    grant: OAuthGrant,
  ): Promise<TokenResponse> {
    const { accessTokenTtlSeconds, refreshTokenTtlSeconds } =
      this.config.oauthServer;
    const accessToken = `fgat_${randomToken(32)}`;
    const refreshToken = `fgrt_${randomToken(32)}`;
    const now = Date.now();
    await manager.getRepository(OAuthToken).insert([
      {
        grantId: grant.id,
        kind: 'access',
        tokenHash: sha256Hex(accessToken),
        expiresAt: new Date(now + accessTokenTtlSeconds * 1000),
        rotatedAt: null,
      },
      {
        grantId: grant.id,
        kind: 'refresh',
        tokenHash: sha256Hex(refreshToken),
        expiresAt: new Date(now + refreshTokenTtlSeconds * 1000),
        rotatedAt: null,
      },
    ]);
    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: accessTokenTtlSeconds,
      refresh_token: refreshToken,
      scope: grant.scopes.join(' '),
    };
  }

  // --- Revocation (RFC 7009) -----------------------------------------------------

  /**
   * Disconnects the app that a token belongs to. Answers the same whether
   * or not the token was known, as RFC 7009 says.
   */
  async revoke(token: string, credentials: ClientCredentials): Promise<void> {
    const client = await this.clients.authenticate(credentials);
    if (
      !OAUTH_ACCESS_TOKEN_PATTERN.test(token) &&
      !OAUTH_REFRESH_TOKEN_PATTERN.test(token)
    ) {
      return;
    }
    const found = await this.dataSource.getRepository(OAuthToken).findOne({
      where: { tokenHash: sha256Hex(token) },
      relations: { grant: true },
    });
    if (found?.grant && found.grant.oauthClientId === client.id) {
      await this.revokeGrant(found.grant.id);
    }
  }

  private async revokeGrant(grantId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(OAuthGrant)
        .update(
          { id: grantId, revokedAt: IsNull() },
          { revokedAt: new Date() },
        );
      await manager.getRepository(OAuthToken).delete({ grantId });
    });
    this.touched.delete(grantId);
  }

  // --- Checking access tokens ----------------------------------------------------

  /**
   * Who a presented access token acts for, or null if it is not a valid,
   * current token for this MCP server.
   */
  async authenticate(presented: string): Promise<ApiKeyPrincipal | null> {
    if (!OAUTH_ACCESS_TOKEN_PATTERN.test(presented)) return null;
    const token = await this.dataSource.getRepository(OAuthToken).findOne({
      where: { tokenHash: sha256Hex(presented), kind: 'access' },
      relations: { grant: { oauthClient: true } },
    });
    const grant = token?.grant;
    if (
      !token ||
      !grant?.oauthClient ||
      grant.revokedAt ||
      token.expiresAt.getTime() <= Date.now() ||
      // Audience: only tokens issued for this very MCP server.
      canonicalResource(grant.resource) !==
        canonicalResource(this.config.oauthServer.resource)
    ) {
      return null;
    }
    await this.touch(grant.id);
    return {
      kind: 'apiKey',
      credential: 'oauth',
      userId: grant.userId,
      apiKeyId: grant.id,
      apiKeyName: grant.oauthClient.clientName,
      scopes: grant.scopes,
    };
  }

  private async touch(grantId: string): Promise<void> {
    const now = Date.now();
    if (now - (this.touched.get(grantId) ?? 0) < LAST_USED_GRANULARITY_MS) {
      return;
    }
    this.touched.set(grantId, now);
    await this.dataSource
      .getRepository(OAuthGrant)
      .update({ id: grantId }, { lastUsedAt: new Date() });
  }

  // --- Connected apps, in settings ----------------------------------------------

  async connections(userId: string): Promise<OAuthConnectionDto[]> {
    const grants = await this.dataSource.getRepository(OAuthGrant).find({
      where: { userId, revokedAt: IsNull() },
      relations: { oauthClient: true },
      order: { createdAt: 'DESC' },
    });
    return grants.map((grant) => ({
      id: grant.id,
      clientName: grant.oauthClient?.clientName ?? '',
      redirectHost: grant.oauthClient?.redirectUris[0]
        ? new URL(grant.oauthClient.redirectUris[0]).host
        : '',
      scopes: [...grant.scopes],
      createdAt: grant.createdAt.toISOString(),
      lastUsedAt: grant.lastUsedAt ? grant.lastUsedAt.toISOString() : null,
    }));
  }

  /** Disconnects an app: its tokens stop working at once. */
  async disconnect(userId: string, id: string): Promise<void> {
    const grant = await this.dataSource
      .getRepository(OAuthGrant)
      .findOneBy({ id, userId, revokedAt: IsNull() });
    if (!grant) {
      throw new NotFoundException({
        code: 'connection_not_found',
        message: 'Connected app not found',
      });
    }
    await this.revokeGrant(grant.id);
  }
}
