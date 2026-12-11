module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|lucide-react-native|@sahayakpay/.*)',
  ],
  moduleNameMapper: {
    '^@sahayakpay/contracts$': '<rootDir>/../../packages/contracts/src/index.js',
    '^@sahayakpay/ui-tokens$': '<rootDir>/../../packages/ui-tokens/src/index.js',
    '^@sahayakpay/validation$': '<rootDir>/../../packages/validation/src/index.js',
  },
};
