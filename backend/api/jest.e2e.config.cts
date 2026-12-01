/**
 * End-to-end tests: boot the real Nest application and talk to a real
 * PostgreSQL. Run with `npx nx run api:e2e` (needs `npm run test:db:up`).
 */
module.exports = {
  displayName: 'api-e2e',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
  transform: {
    '^.+\\.[tj]s$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/tsconfig.spec.json',
        // The same OpenAPI derivation as the real build (see the file).
        astTransformers: {
          before: ['<rootDir>/swagger-jest-transformer.cjs'],
        },
      },
    ],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  globalSetup: '<rootDir>/test/support/global-setup.ts',
  setupFiles: ['<rootDir>/test/support/setup-env.ts'],
  // One database, so one worker: suites must not interleave.
  maxWorkers: 1,
  testTimeout: 30000,
};
