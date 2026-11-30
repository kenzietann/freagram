import type { OAuthProfile } from '../oauth.types';

interface ProviderEmail {
  value?: string;
  verified?: boolean;
  primary?: boolean;
}

interface ProviderProfile {
  id?: string;
  displayName?: string | null;
  username?: string | null;
  emails?: ProviderEmail[];
  photos?: Array<{ value?: string }>;
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Google reports a single email together with `email_verified`. */
export function mapGoogleProfile(profile: ProviderProfile): OAuthProfile {
  const email = profile.emails?.[0];
  return {
    provider: 'google',
    providerUserId: String(profile.id ?? ''),
    email: clean(email?.value),
    emailVerified: email?.verified === true,
    name: clean(profile.displayName),
    avatarUrl: clean(profile.photos?.[0]?.value),
  };
}

/**
 * GitHub returns every address on the account (requested with
 * `allRawEmails`). Only the primary address counts, and only if GitHub has
 * verified it — an unverified address must never be used to match accounts.
 */
export function mapGithubProfile(profile: ProviderProfile): OAuthProfile {
  const emails = profile.emails ?? [];
  const primary = emails.find((email) => email.primary === true);
  const chosen = primary ?? emails[0];
  return {
    provider: 'github',
    providerUserId: String(profile.id ?? ''),
    email: clean(chosen?.value),
    emailVerified: chosen?.verified === true,
    name: clean(profile.displayName) ?? clean(profile.username),
    avatarUrl: clean(profile.photos?.[0]?.value),
  };
}
