import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../../src/database/typeorm-options';
import { TEST_DATABASE_URL, applyTestEnv } from './test-env';

/**
 * Runs once before the e2e suite: wipes the test database and rebuilds the
 * schema from migrations only, exactly as a production deploy would.
 */
export default async function globalSetup(): Promise<void> {
  applyTestEnv();
  assertLooksLikeTestDatabase(TEST_DATABASE_URL);

  const dataSource = new DataSource(
    buildDataSourceOptions({
      url: TEST_DATABASE_URL,
      ssl: false,
      runMigrations: false,
      poolSize: 2,
    }),
  );

  try {
    await dataSource.initialize();
  } catch (error) {
    throw new Error(
      `Could not connect to the e2e test database.\n` +
        `Start it with:  npm run test:db:up\n` +
        `(or set TEST_DATABASE_URL to a disposable PostgreSQL database)\n` +
        `Cause: ${(error as Error).message}`,
      { cause: error },
    );
  }

  try {
    await dataSource.query('DROP SCHEMA IF EXISTS public CASCADE');
    await dataSource.query('CREATE SCHEMA public');
    await dataSource.runMigrations({ transaction: 'each' });
  } finally {
    await dataSource.destroy();
  }
}

/** Guard rail: this setup drops the whole schema, so refuse anything that is not obviously a test database. */
function assertLooksLikeTestDatabase(url: string): void {
  const databaseName = new URL(url).pathname.replace(/^\//, '');
  if (!/test/i.test(databaseName)) {
    throw new Error(
      `Refusing to run e2e tests against database "${databaseName}": ` +
        `the database name must contain "test".`,
    );
  }
}
