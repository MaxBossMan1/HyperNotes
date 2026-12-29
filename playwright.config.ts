import { defineConfig } from "@playwright/test";

const development = process.env.E2E_MODE === "development";
const port = development ? 3101 : 3100;
const bundler = development && process.env.E2E_WEBPACK === "1" ? " --webpack" : "";
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: process.env.E2E_NOTES === "1" ? "notes.spec.ts" : "**/*.spec.ts",
  testIgnore: process.env.E2E_NOTES === "1" ? [] : "notes.spec.ts",
  outputDir: process.env.E2E_NOTES === "1" ? "test-results/notes" : "test-results/workspace",
  ...(process.env.E2E_NOTES === "1" ? { workers: 1 } : {}),
  forbidOnly: !!process.env.CI,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  projects: [
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    env: { E2E_OWNER_EMAIL: "", E2E_SECOND_EMAIL: "", E2E_PASSWORD: "" },
    command: `npm run ${development ? "dev" : "start"} -- --hostname 127.0.0.1 --port ${port}${bundler}`,
    url: baseURL,
    timeout: 120_000,
  },
});
