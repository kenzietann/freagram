import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  MAX_OAUTH_CLIENT_NAME_LENGTH,
  MAX_OAUTH_REDIRECT_URIS,
} from '@freagram/shared';
import { DataSource } from 'typeorm';
import { randomToken, safeEqual, sha256Hex } from '../common/crypto';
import { AppConfig } from '../config/app-config';
import {
  OAuthClient,
  type OAuthTokenEndpointAuthMethod,
} from '../database/entities';
import {
  ClientMetadataFetcher,
  isMetadataDocumentUrl,
} from './client-metadata.fetcher';
import { OAuthError } from './oauth-error';
import { redirectUriProblem } from './redirect-uris';

/** A metadata document is read again when it is older than this. */
const METADATA_MAX_AGE_MS = 60 * 60 * 1000;
/** Apps registered on the spot that never connected anybody are cleared after this. */
const UNUSED_CLIENT_DAYS = 30;
const AUTH_METHODS: readonly OAuthTokenEndpointAuthMethod[] = [
  'none',
  'client_secret_post',
  'client_secret_basic',
];
const UNIQUE_VIOLATION = '23505';

/** How an app proved who it is at the token endpoint. */
export interface ClientCredentials {
  clientId: string;
  /** Present for confidential clients. */
  secret?: string;
  method: OAuthTokenEndpointAuthMethod;
}

/** The answer to dynamic client registration (RFC 7591 §3.2.1). */
export interface RegisteredClient {
  client_id: string;
  client_id_issued_at: number;
  client_secret?: string;
  client_secret_expires_at?: number;
  client_name: string;
  client_uri?: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: OAuthTokenEndpointAuthMethod;
}

function invalidMetadata(description: string): OAuthError {
  return new OAuthError('invalid_client_metadata', description);
}

/**
 * The apps that connect to Freagram's MCP server by OAuth: registered on
 * the spot, or known by their client ID metadata document.
 */
@Injectable()
export class OAuthClientsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: AppConfig,
    private readonly fetcher: ClientMetadataFetcher,
  ) {}

  private get clients() {
    return this.dataSource.getRepository(OAuthClient);
  }

  /** Dynamic client registration (RFC 7591). Anyone may register an app. */
  async register(body: unknown): Promise<RegisteredClient> {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw invalidMetadata('The registration request must be a JSON object.');
    }
    const fields = body as Record<string, unknown>;

    const redirectUris = fields['redirect_uris'];
    if (!Array.isArray(redirectUris) || redirectUris.length === 0) {
      throw new OAuthError(
        'invalid_redirect_uri',
        'redirect_uris must list at least one address.',
      );
    }
    if (redirectUris.length > MAX_OAUTH_REDIRECT_URIS) {
      throw new OAuthError(
        'invalid_redirect_uri',
        `At most ${MAX_OAUTH_REDIRECT_URIS} redirect_uris.`,
      );
    }
    for (const uri of redirectUris) {
      const problem = redirectUriProblem(uri);
      if (problem) throw new OAuthError('invalid_redirect_uri', problem);
    }

    // RFC 7591's default is client_secret_basic.
    const method =
      fields['token_endpoint_auth_method'] ?? 'client_secret_basic';
    if (!AUTH_METHODS.includes(method as OAuthTokenEndpointAuthMethod)) {
      throw invalidMetadata(
        `token_endpoint_auth_method must be one of ${AUTH_METHODS.join(', ')}.`,
      );
    }
    const responseTypes = fields['response_types'];
    if (
      responseTypes !== undefined &&
      (!Array.isArray(responseTypes) || !responseTypes.includes('code'))
    ) {
      throw invalidMetadata('Only the "code" response type is supported.');
    }
    const grantTypes = fields['grant_types'];
    if (
      grantTypes !== undefined &&
      (!Array.isArray(grantTypes) || !grantTypes.includes('authorization_code'))
    ) {
      throw invalidMetadata(
        'Only the authorization_code grant (with refresh_token) is supported.',
      );
    }

    const firstHost = new URL(redirectUris[0] as string).host;
    const rawName = fields['client_name'];
    const clientName =
      typeof rawName === 'string' && rawName.trim()
        ? rawName.trim().slice(0, MAX_OAUTH_CLIENT_NAME_LENGTH)
        : firstHost;
    const rawUri = fields['client_uri'];
    const clientUri =
      typeof rawUri === 'string' &&
      rawUri.length <= 2048 &&
      /^https:\/\//.test(rawUri)
        ? rawUri
        : null;

    await this.forgetUnused();

    const authMethod = method as OAuthTokenEndpointAuthMethod;
    const secret = authMethod === 'none' ? null : `fgcs_${randomToken(32)}`;
    const saved = await this.clients.save(
      this.clients.create({
        clientId: `fgc_${randomToken(24)}`,
        registration: 'dynamic',
        clientSecretHash: secret ? sha256Hex(secret) : null,
        tokenEndpointAuthMethod: authMethod,
        clientName,
        clientUri,
        redirectUris: redirectUris as string[],
        metadataFetchedAt: null,
      }),
    );
    return {
      client_id: saved.clientId,
      client_id_issued_at: Math.floor(saved.createdAt.getTime() / 1000),
      ...(secret && { client_secret: secret, client_secret_expires_at: 0 }),
      client_name: saved.clientName,
      ...(saved.clientUri && { client_uri: saved.clientUri }),
      redirect_uris: saved.redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: saved.tokenEndpointAuthMethod,
    };
  }

  /**
   * The app an authorization request is from. A metadata document is read
   * (again, if the copy kept is old); a registered app must exist.
   */
  async forAuthorization(clientId: string): Promise<OAuthClient> {
    if (this.isMetadataDocument(clientId)) {
      const known = await this.clients.findOneBy({ clientId });
      const fresh =
        known?.metadataFetchedAt &&
        Date.now() - known.metadataFetchedAt.getTime() < METADATA_MAX_AGE_MS;
      if (known && fresh) return known;
      const metadata = await this.fetcher.fetch(clientId);
      return this.saveMetadataClient(clientId, metadata, known);
    }
    const client = await this.clients.findOneBy({
      clientId,
      registration: 'dynamic',
    });
    if (!client) {
      throw new OAuthError('invalid_client', 'Unknown client_id.');
    }
    return client;
  }

  /**
   * The app making a token request, if it proves to be who it says:
   * public apps by their id alone (PKCE binds the code to them),
   * confidential ones by their secret too.
   */
  async authenticate(credentials: ClientCredentials): Promise<OAuthClient> {
    const client = await this.clients.findOneBy({
      clientId: credentials.clientId,
    });
    const unknown = new OAuthError(
      'invalid_client',
      'Client authentication failed.',
      401,
    );
    if (!client) throw unknown;
    if (client.tokenEndpointAuthMethod === 'none') {
      if (credentials.secret !== undefined) throw unknown;
      return client;
    }
    if (
      credentials.secret === undefined ||
      credentials.method !== client.tokenEndpointAuthMethod ||
      !client.clientSecretHash ||
      !safeEqual(sha256Hex(credentials.secret), client.clientSecretHash)
    ) {
      throw unknown;
    }
    return client;
  }

  private isMetadataDocument(clientId: string): boolean {
    return isMetadataDocumentUrl(
      clientId,
      this.config.oauthServer.allowPrivateMetadataHosts,
    );
  }

  private async saveMetadataClient(
    clientId: string,
    metadata: {
      clientName: string;
      clientUri: string | null;
      redirectUris: string[];
    },
    known: OAuthClient | null,
  ): Promise<OAuthClient> {
    const values = {
      clientName: metadata.clientName,
      clientUri: metadata.clientUri,
      redirectUris: metadata.redirectUris,
      metadataFetchedAt: new Date(),
    };
    if (known) {
      await this.clients.update({ id: known.id }, values);
      return { ...known, ...values };
    }
    try {
      return await this.clients.save(
        this.clients.create({
          clientId,
          registration: 'metadata_document',
          clientSecretHash: null,
          tokenEndpointAuthMethod: 'none',
          ...values,
        }),
      );
    } catch (error) {
      // Two first requests of the same app at once: the other one won.
      const clash =
        (error as { driverError?: { code?: string } }).driverError?.code ===
        UNIQUE_VIOLATION;
      if (!clash) throw error;
      return this.clients.findOneByOrFail({ clientId });
    }
  }

  /**
   * Registration is open to anyone, so registrations that never led to a
   * connection are not kept forever.
   */
  private async forgetUnused(): Promise<void> {
    await this.dataSource.query(
      `DELETE FROM "oauth_clients" c
        WHERE c."registration" = 'dynamic'
          AND c."created_at" < now() - interval '${UNUSED_CLIENT_DAYS} days'
          AND NOT EXISTS (SELECT 1 FROM "oauth_grants" g WHERE g."oauth_client_id" = c."id")
          AND NOT EXISTS (SELECT 1 FROM "oauth_codes" o WHERE o."oauth_client_id" = c."id")`,
    );
  }
}
