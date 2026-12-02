import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests. Next 16 allows one dev server per project directory, so the tests
 * reuse a running `npm run dev` when there is one and otherwise start their own.
 * Each run signs up throwaway users (e2e-<timestamp>@example.test); the global teardown
 * removes those accounts again.
 */
const PORT = 3000;

export default defineConfig({
  testDir: "./e2e",
  globalTeardown: "./e2e/global-teardown.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : {
        command: `npm run dev -- --port ${PORT}`,
        url: `http://localhost:${PORT}/login`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
