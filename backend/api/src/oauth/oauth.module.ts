import { Global, Module } from '@nestjs/common';
import { ClientMetadataFetcher } from './client-metadata.fetcher';
import { OAuthClientsService } from './oauth-clients.service';
import { OAuthController } from './oauth.controller';
import { OAuthService } from './oauth.service';

/**
 * Freagram as an OAuth authorization server for its MCP server. Global, so
 * that the authentication guard can check the access tokens it issues.
 */
@Global()
@Module({
  controllers: [OAuthController],
  providers: [ClientMetadataFetcher, OAuthClientsService, OAuthService],
  exports: [OAuthService],
})
export class OAuthModule {}
