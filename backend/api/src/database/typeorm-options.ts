import type { DataSourceOptions } from 'typeorm';
import { ENTITIES } from './entities';
import { MIGRATIONS } from './migrations';
import { SafeTypeOrmLogger } from './safe-typeorm-logger';
import { SnakeNamingStrategy } from './snake-naming.strategy';

export interface DatabaseSettings {
  url: string;
  ssl: boolean;
  runMigrations: boolean;
  poolSize: number;
}

/**
 * Single source of truth for the TypeORM connection. Used by the Nest module,
 * the TypeORM CLI data source and the test helpers.
 *
 * `synchronize` is always false: every schema change ships as a migration.
 */
export function buildDataSourceOptions(
  settings: DatabaseSettings,
): DataSourceOptions {
  return {
    type: 'postgres',
    url: settings.url,
    ssl: settings.ssl ? { rejectUnauthorized: true } : false,
    entities: [...ENTITIES],
    migrations: [...MIGRATIONS],
    migrationsRun: settings.runMigrations,
    migrationsTransactionMode: 'each',
    synchronize: false,
    namingStrategy: new SnakeNamingStrategy(),
    // gen_random_uuid() is built into PostgreSQL 13+, so no extension is needed.
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    logger: new SafeTypeOrmLogger(),
    maxQueryExecutionTime: 1000,
    poolSize: settings.poolSize,
    applicationName: 'freagram-api',
  };
}
