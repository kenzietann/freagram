/**
 * End-to-end tests: boot the real renderer and draw real diagrams in
 * headless Chromium. Run with `npx nx run renderer:e2e` (needs Playwright's
 * Chromium: `npx playwright install chromium`).
 */
module.exports = {
  displayName: 'renderer-e2e',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  // One browser at a time keeps the timings in the tests meaningful.
  maxWorkers: 1,
  testTimeout: 60000,
};
