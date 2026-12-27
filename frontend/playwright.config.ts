import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",

  fullyParallel: false,

  workers: 1,

  forbidOnly: true,

  retries: 0,

  timeout: 60_000,

  expect: {
    timeout: 10_000,
  },

  reporter: [
    ["list"],
    ["html", {
      outputFolder: "playwright-report",
      open: "never",
    }],
  ],

  outputDir: "test-results",

  use: {
    baseURL: "http://127.0.0.1:3100",

    headless: true,

    actionTimeout: 15_000,

    navigationTimeout: 30_000,

    screenshot: "off",

    trace: "off",

    video: "off",
  },

  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
      },
    },
  ],
});
