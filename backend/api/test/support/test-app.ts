import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app/app.module';
import { configureApp } from '../../src/app/configure-app';
import { AppConfig } from '../../src/config/app-config';

export interface TestApp {
  app: NestExpressApplication;
  dataSource: DataSource;
  config: AppConfig;
  /** Removes every row, leaving the schema in place. */
  resetDatabase(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Boots the real application (same pipeline as main.ts) against the test
 * database. `env` is applied to `process.env` before the app reads its
 * configuration and restored when the app is closed.
 */
export async function createTestApp(
  env: Record<string, string | undefined> = {},
): Promise<TestApp> {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(env)) {
    previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger: ['error', 'warn'],
  });
  const config = app.get(AppConfig);
  configureApp(app, config);
  await app.init();

  const dataSource = app.get(DataSource);

  return {
    app,
    config,
    dataSource,
    resetDatabase: async () => {
      const tables = dataSource.entityMetadatas
        .map((metadata) => `"${metadata.tableName}"`)
        .join(', ');
      await dataSource.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
    },
    close: async () => {
      await app.close();
      for (const [key, value] of previous) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
}
