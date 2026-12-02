import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { deriveKey } from '../common/crypto';
import { AppConfig } from '../config/app-config';
import { ApiKeysController } from './api-keys.controller';
import { ApiKeysService } from './api-keys.service';
import { AuthController } from './auth.controller';
import { AccountEmailService } from './account-email.service';
import { PendingSignupService } from './pending-signup.service';
import { AuthService } from './auth.service';
import { CsrfService } from './csrf.service';
import { AuthGuard } from './guards/auth.guard';
import { OAuthExceptionFilter } from './oauth-exception.filter';
import { OAuthStateStore } from './oauth-state.store';
import { SessionService } from './session.service';
import { GithubStrategy } from './strategies/github.strategy';
import { GoogleStrategy } from './strategies/google.strategy';

const JWT_ISSUER = 'freagram';
const JWT_AUDIENCE = 'freagram:web';

@Global()
@Module({
  imports: [
    PassportModule.register({ session: false }),
    JwtModule.registerAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        secret: deriveKey(config.auth.jwtSecret, 'access-token'),
        signOptions: {
          algorithm: 'HS256',
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
      }),
    }),
  ],
  controllers: [AuthController, ApiKeysController],
  providers: [
    AuthService,
    AccountEmailService,
    PendingSignupService,
    ApiKeysService,
    SessionService,
    CsrfService,
    OAuthStateStore,
    OAuthExceptionFilter,
    // A provider is only registered with Passport when it is configured;
    // unconfigured providers answer with `provider_disabled`.
    {
      provide: GoogleStrategy,
      inject: [AppConfig, OAuthStateStore],
      useFactory: (config: AppConfig, store: OAuthStateStore) =>
        config.oauth.google
          ? new GoogleStrategy(config.oauth.google, store)
          : null,
    },
    {
      provide: GithubStrategy,
      inject: [AppConfig, OAuthStateStore],
      useFactory: (config: AppConfig, store: OAuthStateStore) =>
        config.oauth.github
          ? new GithubStrategy(config.oauth.github, store)
          : null,
    },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [SessionService, CsrfService, ApiKeysService],
})
export class AuthModule {}
