export const OAUTH_PROVIDERS = ['google', 'github'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export function isOAuthProvider(value: unknown): value is OAuthProvider {
  return (
    typeof value === 'string' &&
    (OAUTH_PROVIDERS as readonly string[]).includes(value)
  );
}

export const OAUTH_PROVIDER_LABELS: Record<OAuthProvider, string> = {
  google: 'Google',
  github: 'GitHub',
};

/** Why an OAuth sign-in or account connection did not complete. */
export const OAUTH_ERROR_CODES = [
  'access_denied',
  'email_unverified',
  'state_mismatch',
  'provider_error',
  'provider_disabled',
  'account_in_use',
  'provider_already_connected',
  'rate_limited',
] as const;
export type OAuthErrorCode = (typeof OAUTH_ERROR_CODES)[number];

export interface AuthProvidersDto {
  providers: OAuthProvider[];
}

export interface UserDto {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface ConnectedAccountDto {
  provider: OAuthProvider;
  email: string | null;
  connectedAt: string;
}

export const API_SCOPES = ['diagrams:read', 'diagrams:write'] as const;
export type ApiScope = (typeof API_SCOPES)[number];

/** How the current request is authenticated. */
export type AuthContextDto =
  | { kind: 'session' }
  | { kind: 'apiKey'; keyName: string; scopes: ApiScope[] };

export interface MeDto {
  user: UserDto;
  accounts: ConnectedAccountDto[];
  auth: AuthContextDto;
}

export interface UpdateProfileDto {
  name: string;
}

/** Cookie + header names shared by the API and the web client. */
export const CSRF_COOKIE_NAME = 'fg_csrf';
export const CSRF_HEADER_NAME = 'X-CSRF-Token';
