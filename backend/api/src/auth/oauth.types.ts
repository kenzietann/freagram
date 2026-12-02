import type { OAuthErrorCode, OAuthProvider } from '@freagram/shared';
import type { AuthenticatedRequest } from './principal';

/** A provider profile, normalised to the fields Freagram cares about. */
export interface OAuthProfile {
  provider: OAuthProvider;
  providerUserId: string;
  /** The provider's primary email, if it shared one. */
  email: string | null;
  /** True only when the provider itself vouches for the email address. */
  emailVerified: boolean;
  name: string | null;
  avatarUrl: string | null;
}

/** What we remember across the redirect to the provider and back. */
export interface OAuthAppState {
  mode: 'login' | 'link';
  returnTo: string;
  /** Set in `link` mode: the signed-in user adding a second provider. */
  userId?: string;
  /** The sign-up page's privacy box was ticked: a new account may be made. */
  privacy?: true;
}

export interface OAuthRequest extends AuthenticatedRequest {
  user?: OAuthProfile;
  oauthState?: OAuthAppState;
}

/** A sign-in that did not complete; turned into a redirect with `?error=`. */
export class OAuthFlowError extends Error {
  constructor(
    readonly code: OAuthErrorCode,
    readonly mode: OAuthAppState['mode'] = 'login',
  ) {
    super(`OAuth flow failed: ${code}`);
    this.name = 'OAuthFlowError';
  }
}
