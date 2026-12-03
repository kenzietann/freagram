import type { ApiScope } from './auth';

/**
 * Freagram as an OAuth 2.1 authorization server for its own MCP server, so
 * that AI apps which connect by signing in (claude.ai, ChatGPT…) can use it
 * without an API key. Everything is served from the app's own origin, which
 * is also the issuer.
 */

/** The consent page: a page of the web app, where the person says yes or no. */
export const OAUTH_AUTHORIZE_PATH = '/oauth/authorize';
export const OAUTH_TOKEN_PATH = '/api/oauth/token';
export const OAUTH_REGISTER_PATH = '/api/oauth/register';
export const OAUTH_REVOKE_PATH = '/api/oauth/revoke';

/** RFC 8414 and RFC 9728 documents. */
export const OAUTH_AUTHORIZATION_SERVER_METADATA_PATH =
  '/.well-known/oauth-authorization-server';
export const OAUTH_PROTECTED_RESOURCE_METADATA_PATH =
  '/.well-known/oauth-protected-resource';

/**
 * What an app gets when the request names no scope: reading and changing
 * diagrams, the same as the default API key. Sharing is only ever granted
 * when asked for, and ticked on the consent page.
 */
export const OAUTH_DEFAULT_SCOPES: readonly ApiScope[] = [
  'diagrams:read',
  'diagrams:write',
];

/** Opaque tokens, recognisable at a glance and never confused with API keys. */
export const OAUTH_ACCESS_TOKEN_PATTERN = /^fgat_[A-Za-z0-9_-]{43}$/;
export const OAUTH_REFRESH_TOKEN_PATTERN = /^fgrt_[A-Za-z0-9_-]{43}$/;

/** Lengths the server accepts for what an app says about itself. */
export const MAX_OAUTH_CLIENT_NAME_LENGTH = 100;
export const MAX_OAUTH_REDIRECT_URIS = 10;

/**
 * What the consent page shows about a request, once the server has checked
 * that the app and its return address belong together.
 */
export interface OAuthAuthorizationDetailsDto {
  client: {
    /** As the app calls itself. Anyone can call their app anything. */
    name: string;
    /** Where the person is sent back to: the part that cannot be faked. */
    redirectHost: string;
    /**
     * How the app identified itself: a published document at its own
     * address (`metadata_document`), or registration on the spot (`dynamic`).
     */
    registration: 'metadata_document' | 'dynamic';
    /** The app's web site, if it gave one. */
    uri: string | null;
  };
  /**
   * What the app asks for, read always included: ticked to begin with. The
   * person may tick more or fewer (but never less than read).
   */
  requestedScopes: ApiScope[];
}

/**
 * The server's answer to an authorization request: ask the person — or,
 * when the request cannot go ahead, send the browser straight back to the
 * app with an error.
 */
export type OAuthAuthorizeAnswerDto =
  | { kind: 'consent'; details: OAuthAuthorizationDetailsDto }
  | { kind: 'redirect'; redirectTo: string };

/** The parameters of an authorization request, as the app sent them. */
export interface OAuthAuthorizationRequestDto {
  response_type?: string;
  client_id?: string;
  redirect_uri?: string;
  scope?: string;
  state?: string;
  code_challenge?: string;
  code_challenge_method?: string;
  resource?: string;
}

/** The person's answer on the consent page. */
export interface OAuthDecisionDto extends OAuthAuthorizationRequestDto {
  approve: boolean;
  /** The scopes left ticked, when approving. */
  scopes?: ApiScope[];
}

/** Where to send the browser next: back to the app, with a code or an error. */
export interface OAuthRedirectDto {
  redirectTo: string;
}

/** An app connected by signing in, as listed in settings. */
export interface OAuthConnectionDto {
  id: string;
  clientName: string;
  redirectHost: string;
  scopes: ApiScope[];
  createdAt: string;
  lastUsedAt: string | null;
}
