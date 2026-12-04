module.exports = {
  displayName: 'diagram-render',
  preset: '../../jest.preset.js',
  // This library drives Mermaid and the DOM: it only ever runs in a browser.
  testEnvironment: 'jsdom',
  setupFiles: ['<rootDir>/src/test-setup.ts'],
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/libs/diagram-render',
};
