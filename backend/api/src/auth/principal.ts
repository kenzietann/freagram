import type { ApiScope } from '@freagram/shared';
import type { Request } from 'express';

/**
 * Who is making the request. Every access decision is made against a
 * Principal, never against raw cookies or headers.
 */
export type Principal = UserPrincipal | ApiKeyPrincipal;

/** A person signed in through the web app (cookie session). */
export interface UserPrincipal {
  kind: 'user';
  userId: string;
  /** Refresh-token family id: identifies this browser session. */
  sessionId: string;
}

/**
 * An agent or script calling with `Authorization: Bearer <api key>` — or an
 * AI app the person connected by signing in (OAuth), which is the same
 * thing with a different credential: limited by scopes, named in history.
 */
export interface ApiKeyPrincipal {
  kind: 'apiKey';
  userId: string;
  /** The key's id — or, for an app connected by OAuth, its grant's. */
  apiKeyId: string;
  /** The key's name — or the app's. */
  apiKeyName: string;
  /** Which credential it is. An API key unless said otherwise. */
  credential?: 'apiKey' | 'oauth';
  scopes: readonly ApiScope[];
  /**
   * The door the key came in through: the REST API (the default) or the MCP
   * server. Recorded with every change the key makes.
   */
  via?: 'api' | 'mcp';
}

export interface AuthenticatedRequest extends Request {
  principal?: Principal;
}
