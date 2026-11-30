import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RateLimitModule } from '../common/rate-limit.module';
import { ConfigModule } from '../config/config.module';
import { DatabaseModule } from '../database/database.module';
import { DiagramsModule } from '../diagrams/diagrams.module';
import { FoldersModule } from '../folders/folders.module';
import { HealthModule } from '../health/health.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    // Order matters for global guards: rate limiting runs before authentication.
    RateLimitModule,
    AuthModule,
    HealthModule,
    UsersModule,
    FoldersModule,
    DiagramsModule,
  ],
})
export class AppModule {}
