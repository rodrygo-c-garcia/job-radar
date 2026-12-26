import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['test/support/global-setup.ts'],
    setupFiles: ['test/support/prepare-test-environment.ts'],
    // Every file starts the app on the same database.
    fileParallelism: false,
  },
});
