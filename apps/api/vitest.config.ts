import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
    // Integration files each boot an in-memory mongod; run them serially so the
    // added P4 suites cannot exhaust memory and kill a worker mid-run.
    maxWorkers: 1,
  },
});
