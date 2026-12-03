import os from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Tests always use the separate fruita_test database (spec 14).
    // The rate limits are raised so that ordinary tests can log in many times;
    // test/api/rateLimit.test.js checks the real limits.
    // Uploaded test pictures go to a temporary folder, not the real server/uploads.
    env: {
      NODE_ENV: 'test',
      RATE_LIMIT_LOGIN: '1000',
      RATE_LIMIT_REGISTER: '1000',
      RATE_LIMIT_RESET: '1000',
      RATE_LIMIT_ACTIONS: '1000',
      UPLOAD_DIR: path.join(os.tmpdir(), 'fruita-test-uploads'),
    },
    include: ['test/**/*.test.js'],
    // npm run test:coverage (spec 14.1: at least 80 % of server/src/modules)
    coverage: {
      provider: 'v8',
      include: ['src/modules/**'],
      reporter: ['text-summary'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
    // Test files share one MySQL database, so run them one at a time.
    fileParallelism: false,
    // Each database test file rebuilds fruita_test first, which takes a few seconds.
    hookTimeout: 60000,
    testTimeout: 20000,
  },
});
