import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfig } from '../config/app-config';
import { buildDataSourceOptions } from './typeorm-options';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        ...buildDataSourceOptions(config.database),
        // Fail fast in tests; be patient in real deployments where the
        // database container may still be starting.
        retryAttempts: config.isTest ? 0 : 10,
        retryDelay: 2000,
      }),
    }),
  ],
})
export class DatabaseModule {}
