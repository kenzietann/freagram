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

/** An agent or script calling with `Authorization: Bearer <api key>`. */
export interface ApiKeyPrincipal {
  kind: 'apiKey';
  userId: string;
  apiKeyId: string;
  apiKeyName: string;
  scopes: readonly ApiScope[];
}

export interface AuthenticatedRequest extends Request {
  principal?: Principal;
}
