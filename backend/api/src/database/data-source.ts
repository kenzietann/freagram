/**
 * Data source for the TypeORM CLI (migration:run / revert / generate / show).
 * The running API builds its connection in DatabaseModule from the same options.
 *
 *   npm run db:migrate
 *   npm run db:migrate:revert
 *   npm run db:migrate:generate -- backend/api/src/database/migrations/AddSomething
 */
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AppConfig } from '../config/app-config';
import { buildDataSourceOptions } from './typeorm-options';

const config = AppConfig.fromEnv();

export default new DataSource(
  buildDataSourceOptions({ ...config.database, runMigrations: false }),
);
