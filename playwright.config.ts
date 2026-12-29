import { defineConfig } from "@playwright/test";

const development = process.env.E2E_MODE === "development";
const port = development ? 3101 : 3100;
const bundler = development && process.env.E2E_WEBPACK === "1" ? " --webpack" : "";
const baseURL = `http://127.0.0.1:${port}`;
const suite = process.env.E2E_PORTABILITY === "1"
  ? "portability"
  : process.env.E2E_DASHBOARD === "1"
    ? "dashboard"
    : process.env.E2E_TASKS === "1"
      ? "tasks"
      : process.env.E2E_NOTES === "1"
        ? "notes"
        : "workspace";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: suite === "portability"
    ? "portability.spec.ts"
    : suite === "dashboard"
      ? "dashboard.spec.ts"
      : suite === "tasks"
        ? "tasks.spec.ts"
        : suite === "notes"
          ? "notes.spec.ts"
          : "**/*.spec.ts",
  testIgnore: suite === "workspace" ? ["notes.spec.ts", "tasks.spec.ts", "dashboard.spec.ts", "portability.spec.ts"] : [],
  outputDir: `test-results/${suite}`,
  ...(suite !== "workspace" ? { workers: 1 } : {}),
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
