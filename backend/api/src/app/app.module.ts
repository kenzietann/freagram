import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { RedisModule } from '../redis/redis.module';
import { CollabModule } from '../collab/collab.module';
import { RateLimitModule } from '../common/rate-limit.module';
import { ConfigModule } from '../config/config.module';
import { DatabaseModule } from '../database/database.module';
import { CommentsModule } from '../comments/comments.module';
import { DiagramsModule } from '../diagrams/diagrams.module';
import { FoldersModule } from '../folders/folders.module';
import { HealthModule } from '../health/health.module';
import { LiveDocumentsModule } from '../live/live-documents';
import { McpModule } from '../mcp/mcp.module';
import { OAuthModule } from '../oauth/oauth.module';
import { RenderModule } from '../render/render.module';
import { SharingModule } from '../sharing/sharing.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    // Order matters for global guards: rate limiting runs before authentication.
    RateLimitModule,
    LiveDocumentsModule,
    EmailModule,
    RedisModule,
    OAuthModule,
    AuthModule,
    HealthModule,
    UsersModule,
    FoldersModule,
    DiagramsModule,
    SharingModule,
    CommentsModule,
    RenderModule,
    McpModule,
    CollabModule,
  ],
})
export class AppModule {}
