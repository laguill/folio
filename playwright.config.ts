import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: "**/preservation/**",
  // A cold Vite dependency pre-bundle can take over 30 seconds on constrained CI runners.
  timeout: 60_000,
  use: {
    channel: process.env.FOLIO_TEST_BROWSER,
    baseURL: "http://127.0.0.1:5173",
    trace: "on-first-retry",
  },
  webServer: {
    command: "pnpm --filter @folio/desktop dev --host 127.0.0.1",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
