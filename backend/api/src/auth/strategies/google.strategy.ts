import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type StrategyOptions } from 'passport-google-oauth20';
import type { OAuthProviderConfig } from '../../config/app-config';
import type { OAuthStateStore } from '../oauth-state.store';
import type { OAuthProfile } from '../oauth.types';
import { mapGoogleProfile } from './profile-mappers';

export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(options: OAuthProviderConfig, stateStore: OAuthStateStore) {
    const strategyOptions = {
      clientID: options.clientId,
      clientSecret: options.clientSecret,
      callbackURL: options.callbackUrl,
      scope: ['openid', 'email', 'profile'],
      // The typings only know the legacy store signatures; passport-oauth2
      // dispatches on arity and supports the (req, state, meta, cb) form.
      store: stateStore as unknown as StrategyOptions['store'],
      ...(options.authorizationUrl && {
        authorizationURL: options.authorizationUrl,
      }),
      ...(options.tokenUrl && { tokenURL: options.tokenUrl }),
      ...(options.userProfileUrl && { userProfileURL: options.userProfileUrl }),
    } satisfies StrategyOptions;
    super(strategyOptions);
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Parameters<typeof mapGoogleProfile>[0],
  ): OAuthProfile {
    return mapGoogleProfile(profile);
  }
}
