import { defineConfig } from "@playwright/test";

const development = process.env.E2E_MODE === "development";
const port = development ? 3101 : 3100;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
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
    command: `npm run ${development ? "dev" : "start"} -- --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    timeout: 120_000,
  },
});
