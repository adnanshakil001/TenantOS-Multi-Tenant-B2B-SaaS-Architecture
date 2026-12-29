import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
    // Integration files each boot an in-memory mongod; cap parallelism to avoid
    // exhausting memory and killing a worker mid-run.
    maxWorkers: 2,
  },
});
