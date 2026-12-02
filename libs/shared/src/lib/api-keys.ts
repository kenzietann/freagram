import type { ApiScope } from './auth';

export const MAX_API_KEY_NAME_LENGTH = 100;
/**
 * Anti-abuse bound on how many keys one account can have active at a time.
 * (A key per agent or script is the intended use; this is far beyond that.)
 */
export const MAX_ACTIVE_API_KEYS = 100;

export const API_SCOPE_LABELS: Record<ApiScope, string> = {
  'diagrams:read': 'Read diagrams',
  'diagrams:write': 'Create and change diagrams',
  'diagrams:share': 'Share diagrams',
};

export const API_SCOPE_HINTS: Record<ApiScope, string> = {
  'diagrams:read':
    'List, search, open, validate and render diagrams and folders.',
  'diagrams:write':
    'Create, edit, move, delete and restore diagrams and folders.',
  'diagrams:share':
    'Invite people to diagrams, change their role and make share links.',
};

/** An API key as listed in settings. The key itself is never stored. */
export interface ApiKeyDto {
  id: string;
  name: string;
  /** The first part of the key: enough to recognise it, useless on its own. */
  prefix: string;
  scopes: ApiScope[];
  createdAt: string;
  /** Updated at most once a minute; null if the key was never used. */
  lastUsedAt: string | null;
}

export interface CreateApiKeyDto {
  name: string;
  scopes: ApiScope[];
}

/** The answer to creating a key — the only time the key itself is returned. */
export interface CreatedApiKeyDto extends ApiKeyDto {
  /** `<prefix>_<secret>`. Store it now: it cannot be shown again. */
  key: string;
}

/**
 * The format of a key: a recognisable prefix, an underscore, and 256 random
 * bits. (`fg` + 10 letters and digits, then 43 URL-safe characters.)
 */
export const API_KEY_PATTERN = /^(fg[A-Za-z0-9]{10})_([A-Za-z0-9_-]{43})$/;

/** The prefix of something that looks like a key, without validating it. */
export function apiKeyPrefixOf(key: string): string | null {
  return API_KEY_PATTERN.exec(key)?.[1] ?? null;
}
