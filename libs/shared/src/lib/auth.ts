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
  // A first Google or GitHub sign-in, without agreeing to the privacy policy.
  'privacy_required',
] as const;
export type OAuthErrorCode = (typeof OAUTH_ERROR_CODES)[number];

export interface AuthProvidersDto {
  providers: OAuthProvider[];
}

export interface UserDto {
  id: string;
  email: string;
  name: string;
  /** Set for people who signed up with a password. */
  username: string | null;
  /** Whether they can sign in with a password. */
  hasPassword: boolean;
  /** Whether the address is confirmed (by a provider, or by a link mailed to it). */
  emailVerified: boolean;
  avatarUrl: string | null;
  createdAt: string;
}

/** Lower-case letters, digits, `_` and `-`; 3 to 30 of them. */
export const USERNAME_PATTERN = /^[a-z0-9_-]{3,30}$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface PasswordSignUpDto {
  name: string;
  username: string;
  email: string;
  password: string;
  /** Must be true: the box "I agree to the privacy policy" was ticked. */
  acceptPrivacy: boolean;
}

/**
 * The privacy policy now in force, by the date it took effect. Stored with
 * each account that agrees to it; a new date means a new policy.
 */
export const PRIVACY_POLICY_VERSION = '2026-12-03';

/** The query a sign-up's Google or GitHub button adds once the box is ticked. */
export const PRIVACY_ACCEPTED_PARAM = 'privacy';

export interface PasswordSignInDto {
  /** The username or the email address. */
  identifier: string;
  password: string;
}

export interface ConnectedAccountDto {
  provider: OAuthProvider;
  email: string | null;
  connectedAt: string;
}

export const API_SCOPES = [
  'diagrams:read',
  'diagrams:write',
  'diagrams:share',
] as const;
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
