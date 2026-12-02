import type { OAuthErrorCode } from '@freagram/shared';
import { msg } from '../../core/i18n/i18n.service';

/** What to tell someone when a sign-in or account connection fails. */
export const OAUTH_ERROR_MESSAGES: Record<OAuthErrorCode, string> = {
  access_denied: msg(
    'Sign-in was cancelled. Nothing was shared with Freagram.',
  ),
  email_unverified: msg(
    'Your email address is not verified with that provider. Verify it there, then try again.',
  ),
  state_mismatch: msg(
    'That sign-in attempt expired or was opened in a different browser. Please try again.',
  ),
  provider_error: msg(
    'The sign-in provider did not answer as expected. Please try again.',
  ),
  provider_disabled: msg('That sign-in method is not enabled on this server.'),
  account_in_use: msg(
    'That account is already connected to a different Freagram user.',
  ),
  provider_already_connected: msg(
    'You already have an account from that provider connected. Disconnect it first to switch.',
  ),
  rate_limited: msg('Too many attempts. Wait a minute, then try again.'),
  privacy_required: msg(
    'You are new to Freagram: tick the privacy policy box, then continue with Google or GitHub again.',
  ),
};

export function oauthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  return (
    (OAUTH_ERROR_MESSAGES as Record<string, string>)[code] ??
    msg('Sign-in did not complete. Please try again.')
  );
}
