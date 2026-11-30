import { ENTITIES } from '../src/database/entities';
import { MIGRATIONS } from '../src/database/migrations';
import { type TestApp, createTestApp } from './support/test-app';

describe('Database schema (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('has applied every migration', async () => {
    const rows: Array<{ name: string }> = await testApp.dataSource.query(
      'SELECT name FROM migrations ORDER BY id',
    );
    expect(rows.map((row) => row.name)).toEqual(
      MIGRATIONS.map((migration) => migration.name),
    );
    expect(await testApp.dataSource.showMigrations()).toBe(false);
  });

  it('never enables schema synchronisation', () => {
    expect(testApp.dataSource.options.synchronize).toBe(false);
  });

  it('migrations produce exactly the schema the entities describe', async () => {
    // Ask TypeORM what it would change to make the database match the
    // entities. Any pending statement means an entity changed without a
    // matching migration (or the other way round).
    const pending = await testApp.dataSource.driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((query) => query.query)).toEqual([]);
  });

  it('maps every entity to a table that exists', async () => {
    for (const entity of ENTITIES) {
      const metadata = testApp.dataSource.getMetadata(entity);
      const [{ exists }]: Array<{ exists: boolean }> =
        await testApp.dataSource.query(
          `SELECT EXISTS (
             SELECT 1 FROM information_schema.tables
             WHERE table_schema = 'public' AND table_name = $1
           ) AS "exists"`,
          [metadata.tableName],
        );
      expect(exists).toBe(true);
    }
  });
});
