import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  use: {
    baseURL: "http://127.0.0.1:4173/family-health/",
    viewport: { width: 1180, height: 900 },
    timezoneId: "Asia/Shanghai",
    launchOptions: existsSync(chrome) ? { executablePath: chrome } : {},
  },
  webServer: {
    command: "npm start",
    url: "http://127.0.0.1:4173/family-health/",
    reuseExistingServer: !process.env.CI,
  },
  reporter: "list",
});
