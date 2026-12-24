import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  use: {
    baseURL: process.env.FLEET_URL || "http://127.0.0.1:5080",
    launchOptions: { executablePath: process.env.FLEET_BROWSER || undefined },
  },
});
