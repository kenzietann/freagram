import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type StrategyOptions } from 'passport-github2';
import type { OAuthProviderConfig } from '../../config/app-config';
import type { OAuthStateStore } from '../oauth-state.store';
import type { OAuthProfile } from '../oauth.types';
import { mapGithubProfile } from './profile-mappers';

export class GithubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(options: OAuthProviderConfig, stateStore: OAuthStateStore) {
    const strategyOptions = {
      clientID: options.clientId,
      clientSecret: options.clientSecret,
      callbackURL: options.callbackUrl,
      scope: ['read:user', 'user:email'],
      // Needed to learn which address is primary and whether it is verified.
      allRawEmails: true,
      userAgent: 'freagram',
      // See GoogleStrategy for why this cast is needed.
      store: stateStore as unknown as StrategyOptions['store'],
      ...(options.authorizationUrl && {
        authorizationURL: options.authorizationUrl,
      }),
      ...(options.tokenUrl && { tokenURL: options.tokenUrl }),
      ...(options.userProfileUrl && { userProfileURL: options.userProfileUrl }),
      ...(options.userEmailUrl && { userEmailURL: options.userEmailUrl }),
    } satisfies StrategyOptions;
    super(strategyOptions);
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Parameters<typeof mapGithubProfile>[0],
  ): OAuthProfile {
    return mapGithubProfile(profile);
  }
}
