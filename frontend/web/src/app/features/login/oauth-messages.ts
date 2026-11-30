import type { OAuthErrorCode } from '@freagram/shared';

/** What to tell someone when a sign-in or account connection fails. */
export const OAUTH_ERROR_MESSAGES: Record<OAuthErrorCode, string> = {
  access_denied: 'Sign-in was cancelled. Nothing was shared with Freagram.',
  email_unverified:
    'Your email address is not verified with that provider. Verify it there, then try again.',
  state_mismatch:
    'That sign-in attempt expired or was opened in a different browser. Please try again.',
  provider_error:
    'The sign-in provider did not answer as expected. Please try again.',
  provider_disabled: 'That sign-in method is not enabled on this server.',
  account_in_use:
    'That account is already connected to a different Freagram user.',
  provider_already_connected:
    'You already have an account from that provider connected. Disconnect it first to switch.',
  rate_limited: 'Too many attempts. Wait a minute, then try again.',
};

export function oauthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  return (
    (OAUTH_ERROR_MESSAGES as Record<string, string>)[code] ??
    'Sign-in did not complete. Please try again.'
  );
}
