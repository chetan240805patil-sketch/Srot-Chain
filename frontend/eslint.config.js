import js from '@eslint/js';

const browserGlobals = Object.fromEntries([
  'Blob', 'CustomEvent', 'Event', 'File', 'FormData', 'Image', 'URL',
  'URLSearchParams', 'alert', 'caches', 'clearInterval', 'clearTimeout', 'history',
  'console', 'crypto', 'document', 'fetch', 'indexedDB', 'location',
  'localStorage', 'navigator', 'requestAnimationFrame', 'self', 'sessionStorage',
  'setInterval', 'setTimeout', 'structuredClone', 'window'
].map(name => [name, 'readonly']));

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'scripts/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...browserGlobals,
        process: 'readonly'
      }
    },
    rules: {
      'no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_'
      }]
    }
  }
];
