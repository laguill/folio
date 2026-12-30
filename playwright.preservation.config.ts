import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/preservation",
  outputDir: "./test-results/preservation",
  use: {
    browserName: "chromium",
    channel: process.env.FOLIO_TEST_BROWSER,
    javaScriptEnabled: false,
  },
});
