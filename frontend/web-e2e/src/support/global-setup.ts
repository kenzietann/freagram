import pg from 'pg';
import { DATABASE_URL } from './environment.ts';

/**
 * Runs after the servers are up (the API has applied its migrations) and
 * before the first test: start every run from an empty database.
 */
export default async function globalSetup(): Promise<void> {
  const databaseName = new URL(DATABASE_URL).pathname.replace(/^\//, '');
  if (!/test/i.test(databaseName)) {
    throw new Error(
      `Refusing to wipe database "${databaseName}": its name must contain "test".`,
    );
  }

  const client = new pg.Client({ connectionString: DATABASE_URL });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      'Could not connect to the e2e test database. Start it with: npm run test:db:up',
      { cause: error },
    );
  }
  try {
    // Everything a user owns is removed with the user (foreign keys cascade).
    await client.query('TRUNCATE "users" RESTART IDENTITY CASCADE');
  } finally {
    await client.end();
  }
}
